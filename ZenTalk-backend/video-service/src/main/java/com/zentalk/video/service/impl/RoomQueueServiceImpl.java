package com.zentalk.video.service.impl;

import com.zentalk.video.dto.response.RoomCardDto;
import com.zentalk.video.dto.response.RoomSnapshotResponse;
import com.zentalk.video.entity.User;
import com.zentalk.video.exception.VideoServiceException;
import com.zentalk.video.redis.PresenceService;
import com.zentalk.video.redis.RedisMessagePublisher;
import com.zentalk.video.redis.RoomQueueRepository;
import com.zentalk.video.repository.UserRepository;
import com.zentalk.video.service.RoomQueueService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RoomQueueServiceImpl implements RoomQueueService {

    private final RoomQueueRepository queue;
    private final UserRepository userRepository;
    private final RedisMessagePublisher publisher;
    private final PresenceService presence;

    @Value("${video.queue-snapshot-size:100}")
    private long snapshotSize;

    @Override
    public void enterQueue(String userId) {
        User user = userRepository.findByUserId(userId)
                .orElseThrow(() -> new VideoServiceException("User not found"));
        if (Boolean.FALSE.equals(user.getActive())) {
            throw new VideoServiceException("User is inactive");
        }
        presence.touch(userId);
        if (queue.isUserQueued(userId)) return;
        queue.addUser(userId, Instant.now().toEpochMilli());
        publisher.publishQueueChanged();
    }

    @Override
    public void exitQueue(String userId) {
        if (queue.removeUser(userId)) publisher.publishQueueChanged();
    }

    @Override
    public RoomSnapshotResponse getQueueSnapshot() {
        List<String> ids = queue.getUsers(snapshotSize).stream().toList(); // longest waiting first
        Map<String, User> users = ids.isEmpty() ? Map.of() : userRepository.findByUserIdIn(ids).stream()
                .collect(Collectors.toMap(User::getUserId, Function.identity()));
        List<RoomCardDto> cards = ids.stream()
                .map(users::get).filter(Objects::nonNull)
                .map(u -> new RoomCardDto(u.getUserId(), u.getName(), u.getProfilePhotoUrl(),
                        u.getCommunicationSeconds() == null ? 0L : u.getCommunicationSeconds()))
                .toList();
        return new RoomSnapshotResponse(cards.size(), cards);
    }

    @Override
    public void removeOfflineUsers() {
        boolean changed = false;
        for (String userId : queue.getUsers(0)) { // 0 = everybody
            if (!presence.isOnline(userId)) changed |= queue.removeUser(userId);
        }
        if (changed) publisher.publishQueueChanged();
    }
}
