package com.zentalk.chat.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "chat_messages")
@org.hibernate.annotations.DynamicUpdate
public class ChatMessage {
    @Id
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_pk", updatable = false)
    private User sender;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "receiver_pk", updatable = false)
    private User receiver;

    private String kind;
    private String text;

    @Column(name = "reply_to")
    private String replyTo;

    private Double lat;
    private Double lng;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "file_id")
    private ChatFile file;

    @Column(name = "created_at", updatable = false)
    private long createdAt;

    /** Grows with every change, so a browser can ask for everything since its last visit. */
    @Column(name = "changed_at")
    private long changedAt;

    @Column(name = "delivered_at")
    private Long deliveredAt;

    @Column(name = "read_at")
    private Long readAt;

    private boolean edited;
    private boolean deleted;

    @Column(name = "sender_hidden")
    private boolean senderHidden;

    @Column(name = "receiver_hidden")
    private boolean receiverHidden;

    @Column(name = "sender_reaction")
    private String senderReaction;

    @Column(name = "receiver_reaction")
    private String receiverReaction;

    public boolean isSender(String userId) { return sender.getUserId().equals(userId); }

    public boolean isMember(String userId) { return isSender(userId) || receiver.getUserId().equals(userId); }

    public void touch() { changedAt = System.currentTimeMillis(); }
}
