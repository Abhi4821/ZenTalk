package com.zentalk.video.repository;

import com.zentalk.video.entity.VideoRequest;
import com.zentalk.video.enums.ConnectRequestStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface VideoRequestRepository extends JpaRepository<VideoRequest, Long> {

    Optional<VideoRequest> findByRequestId(String requestId);

    List<VideoRequest> findByStatusAndExpiresAtBefore(ConnectRequestStatus status, Instant instant);

    @Query("select r from VideoRequest r where r.status = :status "
            + "and (r.senderUserId in :users or r.receiverUserId in :users)")
    List<VideoRequest> findInvolving(@Param("users") Collection<String> users,
                                     @Param("status") ConnectRequestStatus status);

    /** Returns 1 only for the first answer, so a request can never be answered twice. */
    @Transactional
    @Modifying
    @Query("update VideoRequest r set r.status = :to, r.updatedAt = :now where r.id = :id and r.status = :from")
    int changeStatus(@Param("id") Long id, @Param("from") ConnectRequestStatus from,
                     @Param("to") ConnectRequestStatus to, @Param("now") Instant now);
}
