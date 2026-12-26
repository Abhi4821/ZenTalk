package com.audio_service.service.impl;

import com.audio_service.dto.request.ConnectRequestDto;
import com.audio_service.dto.response.CallRoomCreatedResponse;
import com.audio_service.dto.response.ConnectResponseDto;
import com.audio_service.entity.User;
import com.audio_service.enums.ConnectRequestStatus;
import com.audio_service.exception.InvalidCallStateException;
import com.audio_service.exception.RequestAlreadyPendingException;
import com.audio_service.exception.RequestNotFoundException;
import com.audio_service.exception.UserNotInQueueException;
import com.audio_service.redis.DistributedLockService;
import com.audio_service.redis.PendingConnectRequest;
import com.audio_service.redis.RedisMessagePublisher;
import com.audio_service.redis.RoomQueueRepository;
import com.audio_service.repository.UserRepository;
import com.audio_service.service.CallSessionService;
import com.audio_service.service.ConnectRequestService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ConnectRequestServiceImpl implements ConnectRequestService {

    private final UserRepository userRepository;
    private final RoomQueueRepository queueRepository;
    private final CallSessionService callSessionService;
    private final DistributedLockService lockService;
    private final RedisMessagePublisher publisher;

    @Value("${audio.queue.request-timeout-seconds:30}")
    private long timeoutSeconds;

    @Override
    public ConnectResponseDto sendRequest(String senderId, ConnectRequestDto request) {
        String receiverId = request.getTargetUserId();
        if (senderId.equals(receiverId)) {
            throw new InvalidCallStateException("You cannot call yourself");
        }

        return lockService.executeForUsers(senderId, receiverId, () -> {
            User sender = userRepository.findByUserId(senderId)
                    .orElseThrow(() -> new InvalidCallStateException("User not found"));

            if (!queueRepository.isUserQueued(senderId)) {
                throw new UserNotInQueueException("Please enter the queue first");
            }
            if (!queueRepository.isUserQueued(receiverId)) {
                throw new UserNotInQueueException("This user is no longer available");
            }
            if (callSessionService.isInCall(senderId) || callSessionService.isInCall(receiverId)) {
                throw new InvalidCallStateException("One of the users is already in a call");
            }
            for (PendingConnectRequest other : queueRepository.getAllPendingRequests()) {
                if (isExpired(other)) continue;
                if (other.getSenderId().equals(senderId)) {
                    throw new RequestAlreadyPendingException("You already have a pending call request");
                }
                if (other.getReceiverId().equals(receiverId)) {
                    throw new RequestAlreadyPendingException("This user is answering another request. Try again soon");
                }
            }

            PendingConnectRequest pending = PendingConnectRequest.builder()
                    .requestId(UUID.randomUUID().toString())
                    .senderId(senderId)
                    .receiverId(receiverId)
                    .createdAt(System.currentTimeMillis())
                    .build();
            queueRepository.savePendingRequest(pending.getRequestId(), pending);

            publisher.publishToUsers(Map.of(
                    "eventType", "REQUEST_RECEIVED",
                    "requestId", pending.getRequestId(),
                    "senderId", senderId,
                    "receiverId", receiverId,
                    "senderName", sender.getName()), receiverId);

            return response(pending, ConnectRequestStatus.PENDING, "Connect request sent successfully");
        });
    }

    @Override
    public ConnectResponseDto cancelRequest(String senderId, String requestId) {
        PendingConnectRequest pending = pending(requestId);
        if (!pending.getSenderId().equals(senderId)) {
            throw new InvalidCallStateException("Only sender can cancel request");
        }
        claim(pending);
        notifyBoth(pending, "REQUEST_CANCELLED");
        return response(pending, ConnectRequestStatus.CANCELLED, "Request cancelled successfully");
    }

    @Override
    public CallRoomCreatedResponse acceptRequest(String receiverId, String requestId) {
        PendingConnectRequest pending = pending(requestId);
        if (!pending.getReceiverId().equals(receiverId)) {
            throw new InvalidCallStateException("Receiver mismatch");
        }

        return lockService.executeForUsers(pending.getSenderId(), receiverId, () -> {
            claim(pending);

            CallRoomCreatedResponse room;
            try {
                room = callSessionService.createRoom(pending.getSenderId(), receiverId, requestId);
            } catch (RuntimeException ex) {
                notifyBoth(pending, "REQUEST_CANCELLED");
                throw ex;
            }

            queueRepository.removeUser(pending.getSenderId());
            queueRepository.removeUser(receiverId);
            publisher.publishQueueChanged();

            // Both users are busy now, so their other requests are over.
            for (PendingConnectRequest other : queueRepository.getAllPendingRequests()) {
                if (involves(other, receiverId) || involves(other, pending.getSenderId())) {
                    if (queueRepository.removePendingRequest(other.getRequestId())) {
                        notifyBoth(other, "REQUEST_CANCELLED");
                    }
                }
            }
            return room;
        });
    }

    @Override
    public ConnectResponseDto rejectRequest(String receiverId, String requestId) {
        PendingConnectRequest pending = pending(requestId);
        if (!pending.getReceiverId().equals(receiverId)) {
            throw new InvalidCallStateException("Receiver mismatch");
        }
        claim(pending);
        notifyBoth(pending, "REQUEST_REJECTED");
        return response(pending, ConnectRequestStatus.REJECTED, "Request rejected");
    }

    @Override
    public boolean isPending(String userId, String requestId) {
        PendingConnectRequest pending =
                (PendingConnectRequest) queueRepository.getPendingRequest(requestId);
        return pending != null && !isExpired(pending) && involves(pending, userId);
    }

    @Override
    public void expireOldRequests() {
        for (PendingConnectRequest pending : queueRepository.getAllPendingRequests()) {
            if (isExpired(pending) && queueRepository.removePendingRequest(pending.getRequestId())) {
                notifyBoth(pending, "REQUEST_TIMED_OUT");
            }
        }
    }

    private PendingConnectRequest pending(String requestId) {
        PendingConnectRequest pending =
                (PendingConnectRequest) queueRepository.getPendingRequest(requestId);
        if (pending == null || isExpired(pending)) {
            throw new RequestNotFoundException("This call request has expired");
        }
        return pending;
    }

    private void claim(PendingConnectRequest pending) {
        if (!queueRepository.removePendingRequest(pending.getRequestId())) {
            throw new RequestNotFoundException("This call request was already answered");
        }
    }

    private boolean isExpired(PendingConnectRequest pending) {
        return System.currentTimeMillis() - pending.getCreatedAt() >= timeoutSeconds * 1000;
    }

    private boolean involves(PendingConnectRequest pending, String userId) {
        return pending.getSenderId().equals(userId) || pending.getReceiverId().equals(userId);
    }

    private void notifyBoth(PendingConnectRequest pending, String eventType) {
        publisher.publishToUsers(Map.of(
                        "eventType", eventType,
                        "requestId", pending.getRequestId(),
                        "senderId", pending.getSenderId(),
                        "receiverId", pending.getReceiverId()),
                pending.getSenderId(), pending.getReceiverId());
    }

    private ConnectResponseDto response(
            PendingConnectRequest pending, ConnectRequestStatus status, String message) {
        ConnectResponseDto response = new ConnectResponseDto();
        response.setRequestId(pending.getRequestId());
        response.setStatus(status);
        response.setMessage(message);
        return response;
    }
}
