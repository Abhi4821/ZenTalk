package com.audio_service.redis;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Knows which users have an open WebSocket on any server instance.
 * The Redis key expires by itself, so a crashed server or closed tab never leaves a user "online".
 */
@Service
@RequiredArgsConstructor
public class PresenceService {

    private static final String KEY = "audio:online:";
    private static final Duration TTL = Duration.ofSeconds(60);

    private final StringRedisTemplate redis;
    private final Map<String, Set<String>> localSessions = new ConcurrentHashMap<>();

    @Value("${audio.queue.disconnect-grace-seconds:15}")
    private long graceSeconds;

    public void connected(String userId, String sessionId) {
        localSessions.compute(userId, (k, set) -> {
            Set<String> sessions = set == null ? ConcurrentHashMap.newKeySet() : set;
            sessions.add(sessionId);
            return sessions;
        });
        touch(userId);
    }

    /** The user stays online for the grace time, because changing the page also closes the socket. */
    public void disconnected(String userId, String sessionId) {
        Set<String> left = localSessions.computeIfPresent(userId, (k, set) -> {
            set.remove(sessionId);
            return set.isEmpty() ? null : set;
        });
        if (left == null) {
            redis.expire(KEY + userId, Duration.ofSeconds(graceSeconds));
        }
    }

    public void touch(String userId) {
        redis.opsForValue().set(KEY + userId, "1", TTL);
    }

    public boolean isOnline(String userId) {
        return Boolean.TRUE.equals(redis.hasKey(KEY + userId));
    }

    @Scheduled(fixedDelayString = "${audio.queue.heartbeat-seconds:20}000")
    public void refresh() {
        localSessions.keySet().forEach(this::touch);
    }
}
