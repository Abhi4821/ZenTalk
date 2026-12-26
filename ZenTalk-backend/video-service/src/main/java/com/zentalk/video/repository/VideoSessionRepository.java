package com.zentalk.video.repository;

import com.zentalk.video.entity.VideoSession;
import com.zentalk.video.enums.CallEndReason;
import com.zentalk.video.enums.CallStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface VideoSessionRepository extends JpaRepository<VideoSession, Long> {

    Optional<VideoSession> findBySessionId(String sessionId);

    List<VideoSession> findByStatusNot(CallStatus status);

    @Query("select s from VideoSession s where s.status <> :ended and (s.userA = :user or s.userB = :user) "
            + "order by s.id desc")
    List<VideoSession> findOpen(@Param("user") String user, @Param("ended") CallStatus ended);

    /** Returns 1 only for the caller that really ended the call. */
    @Modifying
    @Query("update VideoSession s set s.status = :ended, s.endReason = :reason, s.endedAt = :now "
            + "where s.id = :id and s.status <> :ended")
    int end(@Param("id") Long id, @Param("reason") CallEndReason reason,
            @Param("now") Instant now, @Param("ended") CallStatus ended);

    @Modifying
    @Query("update VideoSession s set s.status = :active, s.startedAt = :now "
            + "where s.id = :id and s.status = :created")
    int markConnected(@Param("id") Long id, @Param("now") Instant now,
                      @Param("active") CallStatus active, @Param("created") CallStatus created);
}
