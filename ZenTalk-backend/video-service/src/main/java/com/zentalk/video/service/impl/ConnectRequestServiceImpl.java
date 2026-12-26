package com.zentalk.video.service.impl;

import com.zentalk.video.dto.request.ConnectRequestDto;
import com.zentalk.video.dto.response.ConnectResponseDto;
import com.zentalk.video.dto.response.VideoSessionCreatedResponse;
import com.zentalk.video.entity.User;
import com.zentalk.video.entity.VideoRequest;
import com.zentalk.video.enums.ConnectRequestStatus;
import com.zentalk.video.exception.VideoServiceException;
import com.zentalk.video.redis.DistributedLockService;
import com.zentalk.video.redis.RedisMessagePublisher;
import com.zentalk.video.redis.RoomQueueRepository;
import com.zentalk.video.repository.UserRepository;
import com.zentalk.video.repository.VideoRequestRepository;
import com.zentalk.video.service.ConnectRequestService;
import com.zentalk.video.service.VideoSessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ConnectRequestServiceImpl implements ConnectRequestService {

    private final VideoRequestRepository requestRepository;
    private final UserRepository userRepository;
    private final RoomQueueRepository queue;
    private final VideoSessionService sessionService;
    private final DistributedLockService lockService;
    private final RedisMessagePublisher publisher;

    @Value("${video.request-timeout-seconds:30}")
    private long timeoutSeconds;

    @Override
    public ConnectResponseDto sendRequest(String senderId, ConnectRequestDto request) {
        String target = request.targetUserId();
        if (senderId.equals(target)) throw new VideoServiceException("Cannot connect to yourself");

        return lockService.executeForUsers(senderId, target, () -> {
            User sender = userRepository.findByUserId(senderId)
                    .orElseThrow(() -> new VideoServiceException("User not found"));
            if (!queue.isUserQueued(senderId))
                throw new VideoServiceException("Please enter the waiting room first", HttpStatus.CONFLICT);
            if (!queue.isUserQueued(target))
                throw new VideoServiceException("This user is no longer available", HttpStatus.CONFLICT);
            if (sessionService.isInCall(senderId) || sessionService.isInCall(target))
                throw new VideoServiceException("One of the users is already in a video call", HttpStatus.CONFLICT);

            Instant now = Instant.now();
            for (VideoRequest other : pendingFor(List.of(senderId, target))) {
                if (other.getExpiresAt().isBefore(now)) continue;
                if (other.getSenderUserId().equals(senderId))
                    throw new VideoServiceException("You already have a pending connect request", HttpStatus.CONFLICT);
                if (other.getReceiverUserId().equals(target))
                    throw new VideoServiceException(
                            "This user is answering another request. Try again soon", HttpStatus.CONFLICT);
            }

            VideoRequest vr = requestRepository.save(VideoRequest.builder()
                    .requestId(UUID.randomUUID().toString().replace("-", ""))
                    .senderUserId(senderId)
                    .receiverUserId(target)
                    .status(ConnectRequestStatus.PENDING)
                    .createdAt(now)
                    .updatedAt(now)
                    .expiresAt(now.plusSeconds(timeoutSeconds))
                    .build());

            publisher.publishToUsers(Map.of(
                    "eventType", "REQUEST_RECEIVED",
                    "requestId", vr.getRequestId(),
                    "senderId", senderId,
                    "receiverId", target,
                    "senderName", sender.getName()), target);
            return new ConnectResponseDto(vr.getRequestId(), "PENDING", "Connect request sent successfully");
        });
    }

    @Override
    public ConnectResponseDto cancelRequest(String senderId, String requestId) {
        VideoRequest vr = find(requestId);
        if (!senderId.equals(vr.getSenderUserId()))
            throw new VideoServiceException("Only sender can cancel this request", HttpStatus.FORBIDDEN);
        claim(vr, ConnectRequestStatus.CANCELLED);
        notifyBoth(vr, "REQUEST_CANCELLED");
        return new ConnectResponseDto(requestId, "CANCELLED", "Connect request cancelled");
    }

    @Override
    public VideoSessionCreatedResponse acceptRequest(String receiverId, String requestId) {
        VideoRequest vr = find(requestId);
        if (!receiverId.equals(vr.getReceiverUserId()))
            throw new VideoServiceException("Only receiver can accept this request", HttpStatus.FORBIDDEN);
        if (vr.getExpiresAt().isBefore(Instant.now()))
            throw new VideoServiceException("This request has expired", HttpStatus.CONFLICT);

        String senderId = vr.getSenderUserId();
        return lockService.executeForUsers(senderId, receiverId, () -> {
            claim(vr, ConnectRequestStatus.ACCEPTED);

            VideoSessionCreatedResponse session;
            try {
                session = sessionService.createSession(senderId, receiverId, requestId);
            } catch (RuntimeException ex) {
                notifyBoth(vr, "REQUEST_CANCELLED");
                throw ex;
            }
            queue.removeUser(receiverId);
            queue.removeUser(senderId);
            publisher.publishQueueChanged();

            // Both users are busy now, so their other requests are over.
            for (VideoRequest other : pendingFor(List.of(senderId, receiverId))) {
                if (change(other, ConnectRequestStatus.TERMINATED)) notifyBoth(other, "REQUEST_CANCELLED");
            }
            return session;
        });
    }

    @Override
    public ConnectResponseDto rejectRequest(String receiverId, String requestId) {
        VideoRequest vr = find(requestId);
        if (!receiverId.equals(vr.getReceiverUserId()))
            throw new VideoServiceException("Only receiver can reject this request", HttpStatus.FORBIDDEN);
        claim(vr, ConnectRequestStatus.REJECTED);
        notifyBoth(vr, "REQUEST_REJECTED");
        return new ConnectResponseDto(requestId, "REJECTED", "Connect request rejected");
    }

    @Override
    public boolean isPending(String userId, String requestId) {
        return requestRepository.findByRequestId(requestId)
                .filter(r -> r.getStatus() == ConnectRequestStatus.PENDING)
                .filter(r -> r.getExpiresAt().isAfter(Instant.now()))
                .filter(r -> userId.equals(r.getSenderUserId()) || userId.equals(r.getReceiverUserId()))
                .isPresent();
    }

    @Override
    public void expireOldRequests() {
        for (VideoRequest vr : requestRepository.findByStatusAndExpiresAtBefore(
                ConnectRequestStatus.PENDING, Instant.now())) {
            if (change(vr, ConnectRequestStatus.TIMED_OUT)) notifyBoth(vr, "REQUEST_TIMED_OUT");
        }
    }

    private List<VideoRequest> pendingFor(List<String> users) {
        return requestRepository.findInvolving(users, ConnectRequestStatus.PENDING);
    }

    private VideoRequest find(String requestId) {
        return requestRepository.findByRequestId(requestId)
                .orElseThrow(() -> new VideoServiceException("Request not found", HttpStatus.NOT_FOUND));
    }

    private boolean change(VideoRequest vr, ConnectRequestStatus to) {
        return requestRepository.changeStatus(
                vr.getId(), ConnectRequestStatus.PENDING, to, Instant.now()) == 1;
    }

    private void claim(VideoRequest vr, ConnectRequestStatus to) {
        if (!change(vr, to))
            throw new VideoServiceException("Request is no longer pending", HttpStatus.CONFLICT);
    }

    private void notifyBoth(VideoRequest vr, String eventType) {
        publisher.publishToUsers(Map.of(
                        "eventType", eventType,
                        "requestId", vr.getRequestId(),
                        "senderId", vr.getSenderUserId(),
                        "receiverId", vr.getReceiverUserId()),
                vr.getSenderUserId(), vr.getReceiverUserId());
    }
}
