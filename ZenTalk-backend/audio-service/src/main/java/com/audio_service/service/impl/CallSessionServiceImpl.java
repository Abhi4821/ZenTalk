package com.audio_service.service.impl;

import com.audio_service.dto.request.CallEndRequestDto;
import com.audio_service.dto.response.CallRoomCreatedResponse;
import com.audio_service.dto.response.CurrentCallResponse;
import com.audio_service.entity.CallLog;
import com.audio_service.entity.User;
import com.audio_service.enums.CallEndReason;
import com.audio_service.enums.CallStatus;
import com.audio_service.exception.InvalidCallStateException;
import com.audio_service.redis.PresenceService;
import com.audio_service.redis.RedisMessagePublisher;
import com.audio_service.repository.CallLogRepository;
import com.audio_service.repository.UserRepository;
import com.audio_service.service.CallSessionService;
import com.audio_service.util.RoomIdGenerator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional
public class CallSessionServiceImpl implements CallSessionService {

    private static final Duration JOIN_TIME = Duration.ofSeconds(30);

    private final CallLogRepository callLogRepository;
    private final UserRepository userRepository;
    private final RedisMessagePublisher publisher;
    private final PresenceService presence;

    @Override
    public CallRoomCreatedResponse createRoom(String callerId, String receiverId, String requestId) {
        User caller = userRepository.findByUserId(callerId)
                .orElseThrow(() -> new InvalidCallStateException("Caller not found"));
        User receiver = userRepository.findByUserId(receiverId)
                .orElseThrow(() -> new InvalidCallStateException("Receiver not found"));

        if (isInCall(callerId) || isInCall(receiverId)) {
            throw new InvalidCallStateException("One of the users is already in a call");
        }

        String roomId = RoomIdGenerator.generate();
        callLogRepository.save(CallLog.builder()
                .roomId(roomId)
                .caller(caller)
                .receiver(receiver)
                .status(CallStatus.ACTIVE)
                .startedAt(LocalDateTime.now())
                .durationSeconds(0L)
                .build());

        publisher.publishToUsers(Map.of(
                "eventType", "CALL_STARTED",
                "requestId", requestId,
                "roomId", roomId,
                "callerId", callerId,
                "receiverId", receiverId), callerId, receiverId);

        CallRoomCreatedResponse response = new CallRoomCreatedResponse();
        response.setRoomId(roomId);
        response.setWebsocketEndpoint("/ws/audio");
        response.setSignalingTopic("/topic/call/" + roomId);
        return response;
    }

    @Override
    public void endCall(String userId, CallEndRequestDto request) {
        CallLog call = memberCall(userId, request.getRoomId());
        end(call, request.getReason() == null ? CallEndReason.USER_ENDED : request.getReason());
    }

    @Override
    public void markConnected(String userId, String roomId) {
        CallLog call = memberCall(userId, roomId);
        if (call.getStatus() == CallStatus.ACTIVE) {
            callLogRepository.markConnected(call.getId(), LocalDateTime.now());
        }
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isInCall(String userId) {
        return !callLogRepository.findForUser(userId, CallStatus.ACTIVE).isEmpty();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isMember(String userId, String roomId) {
        return callLogRepository.isMember(roomId, userId, CallStatus.ACTIVE);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CurrentCallResponse> currentCall(String userId) {
        return callLogRepository.findForUser(userId, CallStatus.ACTIVE).stream().findFirst()
                .map(c -> new CurrentCallResponse(
                        c.getRoomId(), c.getCaller().getUserId(), c.getReceiver().getUserId()));
    }

    @Override
    public void endAbandonedCalls() {
        LocalDateTime joinLimit = LocalDateTime.now().minus(JOIN_TIME);
        for (CallLog call : callLogRepository.findAllByStatus(CallStatus.ACTIVE)) {
            if (call.getStartedAt() != null && call.getStartedAt().isAfter(joinLimit)) continue;
            if (!presence.isOnline(call.getCaller().getUserId())
                    || !presence.isOnline(call.getReceiver().getUserId())) {
                end(call, CallEndReason.DISCONNECTED);
            }
        }
    }

    private CallLog memberCall(String userId, String roomId) {
        CallLog call = callLogRepository.findByRoomId(roomId)
                .orElseThrow(() -> new InvalidCallStateException("Call not found"));
        if (!call.getCaller().getUserId().equals(userId) && !call.getReceiver().getUserId().equals(userId)) {
            throw new InvalidCallStateException("User is not part of this call");
        }
        return call;
    }

    private void end(CallLog call, CallEndReason reason) {
        LocalDateTime now = LocalDateTime.now();
        // Only real talking time counts, not the time spent connecting.
        long duration = call.getConnectedAt() == null
                ? 0 : Math.max(0, Duration.between(call.getConnectedAt(), now).getSeconds());

        if (callLogRepository.end(call.getId(), reason, now, duration,
                CallStatus.ACTIVE, CallStatus.ENDED) == 0) {
            return; // the other side was faster
        }
        if (duration > 0) {
            userRepository.addCommunicationSeconds(
                    List.of(call.getCaller().getId(), call.getReceiver().getId()), duration);
        }
        publisher.publishToUsers(Map.of(
                        "eventType", "CALL_ENDED",
                        "roomId", call.getRoomId(),
                        "durationSeconds", duration,
                        "reason", reason.name()),
                call.getCaller().getUserId(), call.getReceiver().getUserId());
    }
}
