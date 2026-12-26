package com.zentalk.video.websocket;

import com.zentalk.video.redis.RedisMessagePublisher;
import com.zentalk.video.service.VideoSessionService;
import com.zentalk.video.signaling.IceCandidateMessage;
import com.zentalk.video.signaling.ReadyMessage;
import com.zentalk.video.signaling.SdpAnswerMessage;
import com.zentalk.video.signaling.SdpOfferMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.stereotype.Controller;

import java.security.Principal;

/** Relays WebRTC messages between the two members of a call. The sender is always the logged-in user. */
@Slf4j
@Controller
@RequiredArgsConstructor
public class SignalingController {

    private final RedisMessagePublisher publisher;
    private final VideoSessionService videoSessionService;

    @MessageMapping("/ready")
    public void ready(@Payload ReadyMessage message, Principal user, SimpMessageHeaderAccessor accessor) {
        if (!allowed(user, message.getSessionId(), accessor)) return;
        message.setSenderId(user.getName());
        publisher.publishSignal("/topic/video/call/" + message.getSessionId() + "/ready", message);
    }

    @MessageMapping("/offer")
    public void offer(@Payload SdpOfferMessage message, Principal user, SimpMessageHeaderAccessor accessor) {
        if (!allowed(user, message.getSessionId(), accessor)) return;
        message.setSenderId(user.getName());
        publisher.publishSignal("/topic/video/call/" + message.getSessionId() + "/offer", message);
    }

    @MessageMapping("/answer")
    public void answer(@Payload SdpAnswerMessage message, Principal user, SimpMessageHeaderAccessor accessor) {
        if (!allowed(user, message.getSessionId(), accessor)) return;
        message.setSenderId(user.getName());
        publisher.publishSignal("/topic/video/call/" + message.getSessionId() + "/answer", message);
    }

    @MessageMapping("/ice")
    public void ice(@Payload IceCandidateMessage message, Principal user, SimpMessageHeaderAccessor accessor) {
        if (!allowed(user, message.getSessionId(), accessor)) return;
        message.setSenderId(user.getName());
        publisher.publishSignal("/topic/video/call/" + message.getSessionId() + "/ice", message);
    }

    private boolean allowed(Principal user, String sessionId, SimpMessageHeaderAccessor accessor) {
        if (user == null || sessionId == null || accessor.getSessionAttributes() == null) return false;
        // Checked once per call and socket, so ICE messages do not hit the database each time.
        if (sessionId.equals(accessor.getSessionAttributes().get("session"))) return true;
        if (!videoSessionService.isMember(user.getName(), sessionId)) {
            log.warn("Blocked signaling: {} is not a member of session {}", user.getName(), sessionId);
            return false;
        }
        accessor.getSessionAttributes().put("session", sessionId);
        return true;
    }
}
