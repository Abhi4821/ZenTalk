package com.zenhas;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Lets only logged-in users use the AI. The token is checked by auth-service (signature, expiry and logout),
 * and the answer is remembered for one minute.
 */
@Component
public class AuthFilter extends OncePerRequestFilter {

    public static final String USER_ID = "userId";
    private static final Logger log = LoggerFactory.getLogger(AuthFilter.class);
    private static final long REMEMBER_MS = 60_000;

    private record Known(String userId, long until) {}

    private final RestClient auth;
    private final Map<String, Known> known = new ConcurrentHashMap<>();

    public AuthFilter(@Value("${app.auth-service-url}") String authServiceUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);
        this.auth = RestClient.builder().baseUrl(authServiceUrl).requestFactory(factory).build();
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return "OPTIONS".equals(request.getMethod()) || !path.startsWith("/api/") || path.equals("/api/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        String userId;
        try {
            userId = header != null && header.startsWith("Bearer ") ? userId(header) : null;
        } catch (Exception ex) {
            log.error("Login could not be checked with auth-service", ex);
            fail(response, 503, "Login could not be checked. Please try again");
            return;
        }
        if (userId == null) {
            fail(response, 401, "Please log in first");
            return;
        }
        request.setAttribute(USER_ID, userId);
        chain.doFilter(request, response);
    }

    private String userId(String header) {
        long now = System.currentTimeMillis();
        Known hit = known.get(header);
        if (hit != null && hit.until() > now) return hit.userId();
        if (known.size() > 5000) known.values().removeIf(k -> k.until() <= now);
        try {
            Map<?, ?> body = auth.get().uri("/api/v1/profile")
                    .header(HttpHeaders.AUTHORIZATION, header).retrieve().body(Map.class);
            String id = body != null && body.get("data") instanceof Map<?, ?> data
                    ? (String) data.get("userId") : null;
            if (id != null) known.put(header, new Known(id, now + REMEMBER_MS));
            return id;
        } catch (HttpClientErrorException.Unauthorized | HttpClientErrorException.NotFound ex) {
            known.remove(header);
            return null;
        }
    }

    private void fail(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"success\":false,\"message\":\"" + message + "\"}");
    }
}
