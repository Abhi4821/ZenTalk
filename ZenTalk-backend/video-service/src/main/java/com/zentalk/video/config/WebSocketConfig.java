package com.zentalk.video.config;

import com.zentalk.video.service.VideoSessionService;
import com.zentalk.video.websocket.JwtHandshakeInterceptor;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.server.support.DefaultHandshakeHandler;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Configuration
@RequiredArgsConstructor
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private static final Pattern CALL_TOPIC =
            Pattern.compile("^/topic/video/call/([A-Za-z0-9_-]+)/(offer|answer|ice|ready)$");

    private final JwtHandshakeInterceptor jwtHandshakeInterceptor;
    private final ObjectProvider<VideoSessionService> videoSessionService;

    @Value("${app.cors.allowed-origins}")
    private List<String> allowedOrigins;

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws/video")
                .addInterceptors(jwtHandshakeInterceptor)
                .setHandshakeHandler(new DefaultHandshakeHandler() {
                    @Override
                    protected Principal determineUser(
                            ServerHttpRequest request, WebSocketHandler handler, Map<String, Object> attributes) {
                        String userId = (String) attributes.get("userId");
                        return () -> userId;
                    }
                })
                .setAllowedOriginPatterns(allowedOrigins.toArray(String[]::new));
    }

    @Bean
    public ThreadPoolTaskScheduler webSocketHeartbeatScheduler() {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix("ws-heartbeat-");
        return scheduler;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // The server heartbeat keeps proxies from closing the socket and finds dead connections.
        registry.enableSimpleBroker("/topic", "/queue")
                .setHeartbeatValue(new long[]{20000, 0})
                .setTaskScheduler(webSocketHeartbeatScheduler());
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                StompHeaderAccessor accessor =
                        MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
                if (accessor == null || accessor.getCommand() == null) return message;

                String destination = accessor.getDestination();
                if (StompCommand.SEND.equals(accessor.getCommand())) {
                    // Clients may talk to the application only, never directly to other clients.
                    return destination != null && destination.startsWith("/app/") ? message : null;
                }
                if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
                    return maySubscribe(accessor.getUser(), destination) ? message : null;
                }
                return message;
            }
        });
    }

    private boolean maySubscribe(Principal user, String destination) {
        if (user == null || destination == null) return false;
        if (destination.equals("/topic/video/events") || destination.equals("/user/queue/video-events")) return true;
        Matcher matcher = CALL_TOPIC.matcher(destination);
        return matcher.matches() && videoSessionService.getObject().isMember(user.getName(), matcher.group(1));
    }
}
