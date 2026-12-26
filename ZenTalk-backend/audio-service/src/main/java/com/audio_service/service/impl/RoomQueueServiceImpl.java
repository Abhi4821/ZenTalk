package com.audio_service.service.impl;

import com.audio_service.dto.response.RoomCardDto;
import com.audio_service.dto.response.RoomSnapshotResponse;
import com.audio_service.entity.User;
import com.audio_service.enums.RateTier;
import com.audio_service.exception.InvalidCallStateException;
import com.audio_service.exception.UserAlreadyInQueueException;
import com.audio_service.exception.UserNotInQueueException;
import com.audio_service.redis.DistributedLockService;
import com.audio_service.redis.PresenceService;
import com.audio_service.redis.RedisMessagePublisher;
import com.audio_service.redis.RoomQueueRepository;
import com.audio_service.repository.UserRepository;
import com.audio_service.service.RateCalculatorService;
import com.audio_service.service.RoomQueueService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RoomQueueServiceImpl implements RoomQueueService {

    private static final int SNAPSHOT_SIZE = 200;

    private final UserRepository userRepository;
    private final RoomQueueRepository queueRepository;
    private final RateCalculatorService rateCalculatorService;
    private final DistributedLockService lockService;
    private final RedisMessagePublisher publisher;
    private final PresenceService presence;

    @Override
    public void enterQueue(String userId) {
        lockService.execute("queue:" + userId, () -> {
            presence.touch(userId);
            if (queueRepository.isUserQueued(userId)) {
                throw new UserAlreadyInQueueException("User already in queue");
            }
            User user = userRepository.findByUserId(userId)
                    .orElseThrow(() -> new InvalidCallStateException("User not found"));
            if (user.getRateTier() == null) {
                user.setRateTier(RateTier.A);
                userRepository.save(user);
            }
            queueRepository.addUser(userId, rateCalculatorService.calculatePriority(user));
            publisher.publishQueueChanged();
        });
    }

    @Override
    public void exitQueue(String userId) {
        lockService.execute("queue:" + userId, () -> {
            if (!queueRepository.isUserQueued(userId)) {
                throw new UserNotInQueueException("User not in queue");
            }
            queueRepository.removeUser(userId);
            publisher.publishQueueChanged();
        });
    }

    @Override
    public RoomSnapshotResponse getQueueSnapshot() {
        Set<Object> queued = queueRepository.getTopUsers(SNAPSHOT_SIZE);
        List<String> ids = queued == null ? List.of() : queued.stream().map(Object::toString).toList();
        Map<String, User> users = ids.isEmpty() ? Map.of() : userRepository.findCards(ids).stream()
                .collect(Collectors.toMap(User::getUserId, Function.identity()));

        List<RoomCardDto> cards = ids.stream().map(users::get).filter(Objects::nonNull).map(this::card).toList();
        RoomSnapshotResponse response = new RoomSnapshotResponse();
        response.setTotalUsers(cards.size());
        response.setUsers(cards);
        return response;
    }

    @Override
    public void removeOfflineUsers() {
        boolean changed = false;
        Set<Object> queued = queueRepository.getTopUsers(0);
        if (queued == null) return;
        for (Object user : queued) {
            if (!presence.isOnline(user.toString())) {
                queueRepository.removeUser(user.toString());
                changed = true;
            }
        }
        if (changed) publisher.publishQueueChanged();
    }

    private RoomCardDto card(User user) {
        RoomCardDto dto = new RoomCardDto();
        dto.setUserId(user.getUserId());
        dto.setFullName(user.getName());
        dto.setProfilePhoto(user.getProfilePhotoUrl());
        dto.setCountry(user.getCountry() != null ? user.getCountry().getName() : null);
        dto.setState(user.getState() != null ? user.getState().getName() : null);
        dto.setRateTier(user.getRateTier());
        return dto;
    }
}
