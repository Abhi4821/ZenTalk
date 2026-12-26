package com.audio_service.websocket;

import com.audio_service.redis.RedisMessagePublisher;
import com.audio_service.service.CallSessionService;
import com.audio_service.signaling.IceCandidateMessage;
import com.audio_service.signaling.ReadyMessage;
import com.audio_service.signaling.SdpAnswerMessage;
import com.audio_service.signaling.SdpOfferMessage;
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
    private final CallSessionService callSessionService;

    @MessageMapping("/ready")
    public void ready(@Payload ReadyMessage message, Principal user, SimpMessageHeaderAccessor accessor) {
        if (!allowed(user, message.getRoomId(), accessor)) return;
        message.setSenderId(user.getName());
        publisher.publishSignal("/topic/call/" + message.getRoomId() + "/ready", message);
    }

    @MessageMapping("/offer")
    public void offer(@Payload SdpOfferMessage message, Principal user, SimpMessageHeaderAccessor accessor) {
        if (!allowed(user, message.getRoomId(), accessor)) return;
        message.setSenderId(user.getName());
        publisher.publishSignal("/topic/call/" + message.getRoomId() + "/offer", message);
    }

    @MessageMapping("/answer")
    public void answer(@Payload SdpAnswerMessage message, Principal user, SimpMessageHeaderAccessor accessor) {
        if (!allowed(user, message.getRoomId(), accessor)) return;
        message.setSenderId(user.getName());
        publisher.publishSignal("/topic/call/" + message.getRoomId() + "/answer", message);
    }

    @MessageMapping("/ice")
    public void ice(@Payload IceCandidateMessage message, Principal user, SimpMessageHeaderAccessor accessor) {
        if (!allowed(user, message.getRoomId(), accessor)) return;
        message.setSenderId(user.getName());
        publisher.publishSignal("/topic/call/" + message.getRoomId() + "/ice", message);
    }

    private boolean allowed(Principal user, String roomId, SimpMessageHeaderAccessor accessor) {
        if (user == null || roomId == null || accessor.getSessionAttributes() == null) return false;
        // Checked once per room and socket, so ICE messages do not hit the database each time.
        if (roomId.equals(accessor.getSessionAttributes().get("room"))) return true;
        if (!callSessionService.isMember(user.getName(), roomId)) {
            log.warn("Blocked signaling: {} is not a member of room {}", user.getName(), roomId);
            return false;
        }
        accessor.getSessionAttributes().put("room", roomId);
        return true;
    }
}
