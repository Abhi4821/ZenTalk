package com.zentalk.chat.repository;
import com.zentalk.chat.entity.AuthToken;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface AuthTokenRepository extends JpaRepository<AuthToken,Long> {
    Optional<AuthToken> findByTokenHashAndRevokedFalse(String tokenHash);
}