package com.audio_service.scheduler;

import com.audio_service.redis.DistributedLockService;
import com.audio_service.service.CallSessionService;
import com.audio_service.service.ConnectRequestService;
import com.audio_service.service.RoomQueueService;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Cleans up unanswered requests, users who closed the page and abandoned calls. */
@Component
@RequiredArgsConstructor
public class RequestTimeoutScheduler {

    private final ConnectRequestService connectRequestService;
    private final RoomQueueService roomQueueService;
    private final CallSessionService callSessionService;
    private final DistributedLockService lockService;

    @Scheduled(fixedDelay = 2000)
    public void processExpiredRequests() {
        lockService.executeIfFree("scheduler:audio:requests", connectRequestService::expireOldRequests);
    }

    @Scheduled(initialDelay = 30000, fixedDelay = 5000)
    public void processOfflineUsers() {
        lockService.executeIfFree("scheduler:audio:offline", () -> {
            roomQueueService.removeOfflineUsers();
            callSessionService.endAbandonedCalls();
        });
    }
}
