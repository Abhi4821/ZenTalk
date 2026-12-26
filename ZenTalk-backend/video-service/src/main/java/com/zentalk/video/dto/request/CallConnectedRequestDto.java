package com.zentalk.video.dto.request;

import jakarta.validation.constraints.NotBlank;

public record CallConnectedRequestDto(@NotBlank String sessionId) {}
