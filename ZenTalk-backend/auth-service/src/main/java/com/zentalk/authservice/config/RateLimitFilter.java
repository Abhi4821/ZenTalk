package com.zentalk.authservice.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/** Limits login, OTP and registration calls per client address and minute. */
@Component
@Order(Ordered.LOWEST_PRECEDENCE)
public class RateLimitFilter extends OncePerRequestFilter {
    private final int limit;
    private final boolean trustProxy;
    private final ConcurrentHashMap<String, AtomicInteger> hits = new ConcurrentHashMap<>();
    private volatile long window;

    public RateLimitFilter(@Value("${app.rate-limit.requests-per-minute}") int limit,
                           @Value("${app.rate-limit.trust-proxy}") boolean trustProxy) {
        this.limit = limit;
        this.trustProxy = trustProxy;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith("/api/v1/auth/") || "OPTIONS".equals(request.getMethod());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long now = System.currentTimeMillis() / 60_000;
        if (now != window) {
            window = now;
            hits.clear();
        }
        String real = trustProxy ? request.getHeader("X-Real-IP") : null;
        String client = real != null && !real.isBlank() ? real : request.getRemoteAddr();
        if (hits.computeIfAbsent(client, k -> new AtomicInteger()).incrementAndGet() > limit) {
            response.setStatus(429);
            response.setContentType("application/json");
            response.getWriter().write("{\"success\":false,\"message\":\"Too many requests. Please wait a minute\"}");
            return;
        }
        chain.doFilter(request, response);
    }
}
