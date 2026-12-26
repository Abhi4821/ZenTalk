package com.zentalk.chat.entity;

import jakarta.persistence.*;
import lombok.*;

/** Describes an uploaded file. Its content is on disk under the same id. */
@Entity
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "chat_files")
public class ChatFile {
    @Id
    private String id;

    @Column(name = "owner_pk")
    private Long ownerPk;

    private String name;
    private String type;
    private long size;

    @Column(name = "created_at")
    private long createdAt;
}
