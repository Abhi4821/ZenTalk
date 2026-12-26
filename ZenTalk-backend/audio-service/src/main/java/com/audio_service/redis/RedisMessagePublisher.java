package com.audio_service.redis;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;
import java.util.Map;

/** Sends real-time messages through Redis, so every server instance can deliver them to its own sockets. */
@Component
@RequiredArgsConstructor
public class RedisMessagePublisher {

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    /** The waiting room changed. Goes to everybody and carries no personal data. */
    public void publishQueueChanged() {
        send(RedisPubSubConfig.AUDIO_QUEUE_TOPIC,
                new RealtimeEnvelope(null, "/topic/audio/events", Map.of("eventType", "QUEUE_CHANGED")));
    }

    /** A request or call event. Goes only to the given users. */
    public void publishToUsers(Map<String, Object> event, String... userIds) {
        send(RedisPubSubConfig.AUDIO_CALL_TOPIC,
                new RealtimeEnvelope(List.of(userIds), "/queue/audio-events", event));
    }

    /** WebRTC signaling for one room. */
    public void publishSignal(String destination, Object message) {
        send(RedisPubSubConfig.AUDIO_CALL_TOPIC, new RealtimeEnvelope(null, destination, message));
    }

    private void send(String channel, RealtimeEnvelope envelope) {
        final String json;
        try {
            json = objectMapper.writeValueAsString(envelope);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Event could not be serialized", ex);
        }
        // Clients react immediately, so the database change must already be visible to them.
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    redisTemplate.convertAndSend(channel, json);
                }
            });
        } else {
            redisTemplate.convertAndSend(channel, json);
        }
    }
}
