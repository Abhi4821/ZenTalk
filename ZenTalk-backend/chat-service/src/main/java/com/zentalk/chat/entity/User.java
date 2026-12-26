package com.zentalk.chat.entity;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.Immutable;

/** The columns of auth-service's table that a chat needs. Never written here. */
@Entity
@Immutable
@Getter
@Table(name = "users")
public class User {
    @Id
    private Long id;

    @Column(name = "user_id")
    private String userId;

    private String name;

    @Column(name = "profile_photo_url")
    private String profilePhotoUrl;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "state_id")
    private State state;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "country_id")
    private Country country;

    private Boolean active;
}
