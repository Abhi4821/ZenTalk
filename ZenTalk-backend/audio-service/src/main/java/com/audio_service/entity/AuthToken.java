package com.audio_service.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "auth_tokens")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class  AuthToken {

    @Id
    private Long id;

    @Column(name = "token_hash")
    private String tokenHash;

    @Column(name = "token_id")
    private String tokenId;

    @Column(name = "expires_at")
    private Instant expiresAt;

    @Column(name = "revoked")
    private Boolean revoked;

}
