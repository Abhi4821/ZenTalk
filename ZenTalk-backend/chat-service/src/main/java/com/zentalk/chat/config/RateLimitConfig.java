package com.zentalk.chat.config;

import com.zentalk.chat.exception.ChatException;
import com.zentalk.chat.service.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@RequiredArgsConstructor
public class RateLimitConfig implements WebMvcConfigurer {
    private final RateLimiter limiter;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                boolean change = !"GET".equals(request.getMethod()) && !"OPTIONS".equals(request.getMethod());
                if (change && request.getUserPrincipal() != null && !limiter.allow(request.getUserPrincipal().getName()))
                    throw new ChatException(HttpStatus.TOO_MANY_REQUESTS, "Too many messages. Please wait a minute");
                return true;
            }
        }).addPathPatterns("/api/v1/chat/**");
    }
}
