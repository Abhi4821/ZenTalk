package com.audio_service.redis;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class RedisMessageSubscriber {

    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectMapper objectMapper;

    public void receiveMessage(String message) {
        try {
            JsonNode envelope = objectMapper.readTree(message);
            String destination = envelope.get("destination").asText();
            String body = envelope.get("body").toString();
            JsonNode users = envelope.get("users");
            if (users == null || users.isNull()) {
                messagingTemplate.convertAndSend(destination, body);
            } else {
                for (JsonNode user : users) {
                    messagingTemplate.convertAndSendToUser(user.asText(), destination, body);
                }
            }
        } catch (Exception ex) {
            log.error("Real-time message could not be delivered", ex);
        }
    }
}
