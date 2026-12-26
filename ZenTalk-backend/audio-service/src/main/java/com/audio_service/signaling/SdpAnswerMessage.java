package com.audio_service.signaling;

import lombok.*;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SdpAnswerMessage {

    private String roomId;

    private String senderId;

    private String targetUserId;

    private String sdp;

    /** Identifies the connection attempt this message belongs to. */
    private String offerId;
}
