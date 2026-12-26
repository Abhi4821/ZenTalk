package com.zentalk.video.service.impl;

import com.zentalk.video.dto.request.CallEndRequestDto;
import com.zentalk.video.dto.response.CurrentCallResponse;
import com.zentalk.video.dto.response.VideoSessionCreatedResponse;
import com.zentalk.video.entity.VideoSession;
import com.zentalk.video.enums.CallEndReason;
import com.zentalk.video.enums.CallStatus;
import com.zentalk.video.exception.VideoServiceException;
import com.zentalk.video.redis.PresenceService;
import com.zentalk.video.redis.RedisMessagePublisher;
import com.zentalk.video.repository.UserRepository;
import com.zentalk.video.repository.VideoSessionRepository;
import com.zentalk.video.service.VideoSessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class VideoSessionServiceImpl implements VideoSessionService {

    private static final Duration JOIN_TIME = Duration.ofSeconds(30);

    private final VideoSessionRepository repository;
    private final UserRepository userRepository;
    private final RedisMessagePublisher publisher;
    private final PresenceService presence;

    @Override
    public VideoSessionCreatedResponse createSession(String userA, String userB, String requestId) {
        if (isInCall(userA) || isInCall(userB)) {
            throw new VideoServiceException("One of the users is already in a video call", HttpStatus.CONFLICT);
        }
        String sessionId = UUID.randomUUID().toString().replace("-", "");
        repository.save(VideoSession.builder()
                .sessionId(sessionId)
                .userA(userA)
                .userB(userB)
                .status(CallStatus.CREATED)
                .createdAt(Instant.now())
                .build());

        publisher.publishToUsers(Map.of(
                "eventType", "CALL_STARTED",
                "requestId", requestId,
                "sessionId", sessionId,
                "callerId", userA,
                "receiverId", userB), userA, userB);

        String topic = "/topic/video/call/" + sessionId;
        return new VideoSessionCreatedResponse(
                sessionId, "/ws/video", topic + "/offer", topic + "/answer", topic + "/ice");
    }

    @Override
    public void endCall(String userId, CallEndRequestDto request) {
        end(memberSession(userId, request.sessionId()), request.reason());
    }

    @Override
    public void markConnected(String userId, String sessionId) {
        VideoSession session = memberSession(userId, sessionId);
        repository.markConnected(session.getId(), Instant.now(), CallStatus.ACTIVE, CallStatus.CREATED);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isInCall(String userId) {
        return !repository.findOpen(userId, CallStatus.ENDED).isEmpty();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isMember(String userId, String sessionId) {
        return repository.findBySessionId(sessionId)
                .map(s -> s.getStatus() != CallStatus.ENDED
                        && (userId.equals(s.getUserA()) || userId.equals(s.getUserB())))
                .orElse(false);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CurrentCallResponse> currentCall(String userId) {
        return repository.findOpen(userId, CallStatus.ENDED).stream().findFirst()
                .map(s -> new CurrentCallResponse(s.getSessionId(), s.getUserA(), s.getUserB()));
    }

    @Override
    public void endAbandonedCalls() {
        Instant joinLimit = Instant.now().minus(JOIN_TIME);
        for (VideoSession session : repository.findByStatusNot(CallStatus.ENDED)) {
            if (session.getCreatedAt() != null && session.getCreatedAt().isAfter(joinLimit)) continue;
            if (!presence.isOnline(session.getUserA()) || !presence.isOnline(session.getUserB())) {
                end(session, CallEndReason.DISCONNECTED);
            }
        }
    }

    private VideoSession memberSession(String userId, String sessionId) {
        VideoSession session = repository.findBySessionId(sessionId)
                .orElseThrow(() -> new VideoServiceException("Video session not found", HttpStatus.NOT_FOUND));
        if (!userId.equals(session.getUserA()) && !userId.equals(session.getUserB())) {
            throw new VideoServiceException("You are not a member of this session", HttpStatus.FORBIDDEN);
        }
        return session;
    }

    private void end(VideoSession session, CallEndReason reason) {
        Instant now = Instant.now();
        if (repository.end(session.getId(), reason, now, CallStatus.ENDED) == 0) {
            return; // the other side was faster
        }
        long duration = session.getStartedAt() == null
                ? 0 : Math.max(0, Duration.between(session.getStartedAt(), now).getSeconds());
        List<String> users = List.of(session.getUserA(), session.getUserB());
        if (duration > 0) userRepository.addCommunicationSeconds(users, duration);

        publisher.publishToUsers(Map.of(
                "eventType", "CALL_ENDED",
                "sessionId", session.getSessionId(),
                "durationSeconds", duration,
                "reason", reason.name()), session.getUserA(), session.getUserB());
    }
}
