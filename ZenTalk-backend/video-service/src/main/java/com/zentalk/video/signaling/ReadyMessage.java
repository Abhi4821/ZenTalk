package com.zentalk.video.signaling;

import lombok.Data;

@Data
public class ReadyMessage {
    private String sessionId;
    private String senderId;
    private String peerId;
}
