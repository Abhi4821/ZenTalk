package com.zentalk.chat.websocket;

import com.zentalk.chat.dto.ChatRequests;
import com.zentalk.chat.dto.ChatViews.Packet;
import com.zentalk.chat.dto.ChatViews.Push;
import com.zentalk.chat.service.RateLimiter;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.List;

@Controller
@RequiredArgsConstructor
public class TypingController {
    private final Pusher pusher;
    private final RateLimiter limiter;

    /** Not stored. */
    @MessageMapping("/typing")
    public void typing(@Payload ChatRequests.Typing typing, Principal me) {
        if (typing.to() == null || !limiter.allow("typing:" + me.getName())) return;
        pusher.send(List.of(new Push(typing.to(), new Packet("typing", null, me.getName()))));
    }
}
