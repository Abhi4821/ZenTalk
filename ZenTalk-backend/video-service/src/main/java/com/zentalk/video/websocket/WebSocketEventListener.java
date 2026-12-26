package com.zentalk.video.websocket;

import com.zentalk.video.redis.PresenceService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@Component
@RequiredArgsConstructor
public class WebSocketEventListener {

    private final PresenceService presence;

    @EventListener
    public void handleConnected(SessionConnectedEvent event) {
        if (event.getUser() != null) {
            presence.connected(event.getUser().getName(),
                    SimpMessageHeaderAccessor.getSessionId(event.getMessage().getHeaders()));
        }
    }

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        if (event.getUser() != null) {
            presence.disconnected(event.getUser().getName(), event.getSessionId());
        }
    }
}
