package com.zentalk.video.redis;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Repository;

import java.util.Set;

/** Video waiting room: a sorted set, longest waiting user first. */
@Repository
@RequiredArgsConstructor
public class RoomQueueRepository {

    private static final String QUEUE = "video:queue";

    private final StringRedisTemplate redis;

    public void addUser(String userId, double score) {
        redis.opsForZSet().add(QUEUE, userId, score);
    }

    public boolean removeUser(String userId) {
        Long removed = redis.opsForZSet().remove(QUEUE, userId);
        return removed != null && removed > 0;
    }

    public boolean isUserQueued(String userId) {
        return redis.opsForZSet().score(QUEUE, userId) != null;
    }

    public Set<String> getUsers(long limit) {
        Set<String> users = redis.opsForZSet().range(QUEUE, 0, limit - 1);
        return users == null ? Set.of() : users;
    }
}
