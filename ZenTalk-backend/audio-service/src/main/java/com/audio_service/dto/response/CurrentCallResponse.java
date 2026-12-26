package com.audio_service.dto.response;

public record CurrentCallResponse(String roomId, String callerId, String receiverId) {}
