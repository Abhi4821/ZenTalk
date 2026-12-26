package com.audio_service.repository;

import com.audio_service.entity.CallLog;
import com.audio_service.enums.CallEndReason;
import com.audio_service.enums.CallStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface CallLogRepository extends JpaRepository<CallLog,Long> {

    @Query("select c from CallLog c join fetch c.caller join fetch c.receiver where c.roomId = :roomId")
    Optional<CallLog> findByRoomId(@Param("roomId") String roomId);

    @Query("select c from CallLog c join fetch c.caller join fetch c.receiver where c.status = :status")
    List<CallLog> findAllByStatus(@Param("status") CallStatus status);

    @Query("select c from CallLog c join fetch c.caller join fetch c.receiver "
            + "where c.status = :status and (c.caller.userId = :userId or c.receiver.userId = :userId) order by c.id desc")
    List<CallLog> findForUser(@Param("userId") String userId, @Param("status") CallStatus status);

    @Query("select count(c) > 0 from CallLog c where c.roomId = :roomId and c.status = :status "
            + "and (c.caller.userId = :userId or c.receiver.userId = :userId)")
    boolean isMember(@Param("roomId") String roomId, @Param("userId") String userId, @Param("status") CallStatus status);

    /** Returns 1 only for the caller that really ended the call. */
    @Modifying
    @Query("update CallLog c set c.status = :ended, c.endReason = :reason, c.endedAt = :endedAt, "
            + "c.durationSeconds = :duration where c.id = :id and c.status = :active")
    int end(@Param("id") Long id, @Param("reason") CallEndReason reason, @Param("endedAt") LocalDateTime endedAt,
            @Param("duration") long duration, @Param("active") CallStatus active, @Param("ended") CallStatus ended);

    @Modifying
    @Query("update CallLog c set c.connectedAt = :now where c.id = :id and c.connectedAt is null")
    int markConnected(@Param("id") Long id, @Param("now") LocalDateTime now);
}
