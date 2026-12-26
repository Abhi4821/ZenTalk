package com.audio_service.controller;

import com.audio_service.config.IceServerProvider;
import com.audio_service.dto.request.CallConnectedRequestDto;
import com.audio_service.dto.request.CallEndRequestDto;
import com.audio_service.dto.response.ApiResponse;
import com.audio_service.dto.response.CurrentCallResponse;
import com.audio_service.service.CallSessionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/call")
public class CallController {

    private final CallSessionService callSessionService;
    private final IceServerProvider iceServerProvider;

    @PostMapping("/end")
    public ApiResponse<Void> endCall(
            Authentication authentication, @Valid @RequestBody CallEndRequestDto request) {
        callSessionService.endCall(authentication.getName(), request);
        return ApiResponse.successMessage("Call ended successfully");
    }

    @PostMapping("/connected")
    public ApiResponse<Void> connected(
            Authentication authentication, @Valid @RequestBody CallConnectedRequestDto request) {
        callSessionService.markConnected(authentication.getName(), request.roomId());
        return ApiResponse.successMessage("Call connected");
    }

    /** data is null when the user is not in a call. */
    @GetMapping("/current")
    public ApiResponse<CurrentCallResponse> current(Authentication authentication) {
        return ApiResponse.success(callSessionService.currentCall(authentication.getName()).orElse(null));
    }

    @GetMapping("/ice-servers")
    public ApiResponse<List<Map<String, Object>>> iceServers(Authentication authentication) {
        return ApiResponse.success(iceServerProvider.forUser(authentication.getName()));
    }
}
