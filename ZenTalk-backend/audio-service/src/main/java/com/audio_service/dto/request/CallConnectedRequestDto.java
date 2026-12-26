package com.audio_service.dto.request;

import jakarta.validation.constraints.NotBlank;

public record CallConnectedRequestDto(@NotBlank String roomId) {}
