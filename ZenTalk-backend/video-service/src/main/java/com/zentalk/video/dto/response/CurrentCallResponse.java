package com.zentalk.video.dto.response;

/** callerId is the user who sent the request; the caller creates the WebRTC offer. */
public record CurrentCallResponse(String sessionId, String callerId, String receiverId) {}
