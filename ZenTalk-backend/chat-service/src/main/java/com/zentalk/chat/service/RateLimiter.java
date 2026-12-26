package com.zentalk.chat.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/** Counts the changes of each user per minute. */
@Component
public class RateLimiter {
    private final int limit;
    private final ConcurrentHashMap<String, AtomicInteger> hits = new ConcurrentHashMap<>();
    private volatile long window;

    public RateLimiter(@Value("${chat.changes-per-minute}") int limit) { this.limit = limit; }

    public boolean allow(String key) {
        long now = System.currentTimeMillis() / 60_000;
        if (now != window) {
            window = now;
            hits.clear();
        }
        return hits.computeIfAbsent(key, k -> new AtomicInteger()).incrementAndGet() <= limit;
    }
}
