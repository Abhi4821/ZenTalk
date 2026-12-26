package com.zentalk.video.service;

import com.zentalk.video.dto.response.RoomSnapshotResponse;

public interface RoomQueueService {

    void enterQueue(String userId);

    void exitQueue(String userId);

    RoomSnapshotResponse getQueueSnapshot();

    /** Removes users whose browser is closed. */
    void removeOfflineUsers();
}
