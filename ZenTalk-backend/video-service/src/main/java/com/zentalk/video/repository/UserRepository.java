package com.zentalk.video.repository;

import com.zentalk.video.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUserId(String userId);

    List<User> findByUserIdIn(Collection<String> userIds);

    @Modifying
    @Query("update User u set u.communicationSeconds = u.communicationSeconds + :seconds where u.userId in :ids")
    void addCommunicationSeconds(@Param("ids") Collection<String> ids, @Param("seconds") long seconds);
}
