package com.zentalk.chat.websocket;

import com.zentalk.chat.dto.ChatViews.Push;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/** Tells open browsers about a change. A lost push is no problem: the browser asks for changes when it reconnects. */
@Slf4j
@Component
@RequiredArgsConstructor
public class Pusher {
    private final SimpMessagingTemplate template;

    public void send(List<Push> pushes) {
        for (Push push : pushes) {
            try {
                template.convertAndSendToUser(push.userId(), "/queue/chat", push.packet());
            } catch (RuntimeException ex) {
                log.warn("Push to {} failed: {}", push.userId(), ex.getMessage());
            }
        }
    }
}
