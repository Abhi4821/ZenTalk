package com.zentalk.video.scheduler;

import com.zentalk.video.redis.DistributedLockService;
import com.zentalk.video.service.ConnectRequestService;
import com.zentalk.video.service.RoomQueueService;
import com.zentalk.video.service.VideoSessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Cleans up unanswered requests, users who closed the page and abandoned calls. */
@Component
@RequiredArgsConstructor
public class RequestTimeoutScheduler {

    private final ConnectRequestService connectRequestService;
    private final RoomQueueService roomQueueService;
    private final VideoSessionService sessionService;
    private final DistributedLockService lockService;

    @Scheduled(fixedDelay = 2000)
    public void timeoutRequests() {
        lockService.executeIfFree("scheduler:video:requests", connectRequestService::expireOldRequests);
    }

    @Scheduled(initialDelay = 30000, fixedDelay = 5000)
    public void processOfflineUsers() {
        lockService.executeIfFree("scheduler:video:offline", () -> {
            roomQueueService.removeOfflineUsers();
            sessionService.endAbandonedCalls();
        });
    }
}
