package com.audio_service.repository;

import com.audio_service.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User,Long> {

    Optional<User> findByUserId(String userId);

    @Query("select u from User u left join fetch u.country left join fetch u.state where u.userId in :ids")
    List<User> findCards(@Param("ids") Collection<String> ids);

    @Modifying
    @Query("update User u set u.communicationSeconds = u.communicationSeconds + :seconds where u.id in :ids")
    void addCommunicationSeconds(@Param("ids") Collection<Long> ids, @Param("seconds") long seconds);
}
