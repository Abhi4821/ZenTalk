package com.zentalk.video.controller;

import com.zentalk.video.config.IceServerProvider;
import com.zentalk.video.dto.request.CallConnectedRequestDto;
import com.zentalk.video.dto.request.CallEndRequestDto;
import com.zentalk.video.dto.response.ApiResponse;
import com.zentalk.video.dto.response.CurrentCallResponse;
import com.zentalk.video.service.VideoSessionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/video/call")
public class CallController {

    private final VideoSessionService sessionService;
    private final IceServerProvider iceServerProvider;

    @PostMapping("/end")
    public ApiResponse<Void> endCall(
            Authentication authentication, @Valid @RequestBody CallEndRequestDto request) {
        sessionService.endCall(authentication.getName(), request);
        return ApiResponse.successMessage("Call ended successfully");
    }

    @PostMapping("/connected")
    public ApiResponse<Void> connected(
            Authentication authentication, @Valid @RequestBody CallConnectedRequestDto request) {
        sessionService.markConnected(authentication.getName(), request.sessionId());
        return ApiResponse.successMessage("Call connected");
    }

    /** data is null when the user is not in a call. */
    @GetMapping("/current")
    public ApiResponse<CurrentCallResponse> current(Authentication authentication) {
        return ApiResponse.success(sessionService.currentCall(authentication.getName()).orElse(null));
    }

    @GetMapping("/ice-servers")
    public ApiResponse<List<Map<String, Object>>> iceServers(Authentication authentication) {
        return ApiResponse.success(iceServerProvider.forUser(authentication.getName()));
    }
}
