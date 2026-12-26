package com.zentalk.video.service;

import com.zentalk.video.dto.request.CallEndRequestDto;
import com.zentalk.video.dto.response.CurrentCallResponse;
import com.zentalk.video.dto.response.VideoSessionCreatedResponse;

import java.util.Optional;

public interface VideoSessionService {

    VideoSessionCreatedResponse createSession(String userA, String userB, String requestId);

    void endCall(String userId, CallEndRequestDto request);

    void markConnected(String userId, String sessionId);

    boolean isInCall(String userId);

    boolean isMember(String userId, String sessionId);

    Optional<CurrentCallResponse> currentCall(String userId);

    /** Ends calls where one side has left without pressing End. */
    void endAbandonedCalls();
}
