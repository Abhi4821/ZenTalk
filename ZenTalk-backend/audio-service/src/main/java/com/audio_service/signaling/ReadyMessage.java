package com.audio_service.signaling;

import lombok.*;

/** "I have joined the room." A new peerId means the page was opened again. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ReadyMessage {
    private String roomId;
    private String senderId;
    private String peerId;
}
