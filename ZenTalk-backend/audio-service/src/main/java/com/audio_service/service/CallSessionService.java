package com.audio_service.service;

import com.audio_service.dto.request.CallEndRequestDto;
import com.audio_service.dto.response.CallRoomCreatedResponse;
import com.audio_service.dto.response.CurrentCallResponse;
import com.audio_service.enums.CallEndReason;

import java.util.Optional;

public interface CallSessionService {

    CallRoomCreatedResponse createRoom(String callerId, String receiverId, String requestId);

    void endCall(String userId, CallEndRequestDto request);

    void markConnected(String userId, String roomId);

    boolean isInCall(String userId);

    boolean isMember(String userId, String roomId);

    Optional<CurrentCallResponse> currentCall(String userId);

    /** Ends calls whose caller or receiver has left without pressing End. */
    void endAbandonedCalls();
}
