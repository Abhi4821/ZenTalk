package com.zentalk.video.signaling;

import lombok.Data;

@Data
public class IceCandidateMessage {
    private String sessionId;
    private String senderId;
    private String candidate;
    private String sdpMid;
    private Integer sdpMLineIndex;
    /** Identifies the connection attempt this message belongs to. */
    private String offerId;
}
