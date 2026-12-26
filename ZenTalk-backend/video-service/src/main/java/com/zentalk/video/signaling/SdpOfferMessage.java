package com.zentalk.video.signaling;

import lombok.Data;

@Data
public class SdpOfferMessage {
    private String sessionId;
    private String senderId;
    private String sdp;
    /** Identifies the connection attempt this message belongs to. */
    private String offerId;
}
