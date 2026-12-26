package com.zentalk.chat.repository;

import com.zentalk.chat.entity.ChatMessage;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, String> {
    String WITH_PEOPLE = """
            select m from ChatMessage m
            join fetch m.sender s left join fetch s.state left join fetch s.country
            join fetch m.receiver r left join fetch r.state left join fetch r.country
            left join fetch m.file
            """;

    @Query(WITH_PEOPLE + """
            where (s.userId = :user or r.userId = :user)
            and (m.changedAt > :since or (m.changedAt = :since and m.id > :after))
            order by m.changedAt, m.id""")
    List<ChatMessage> changes(String user, long since, String after, Limit limit);

    @Query(WITH_PEOPLE + "where m.id in :ids and r.userId = :receiver")
    List<ChatMessage> received(String receiver, Collection<String> ids);

    @Query("select count(m) > 0 from ChatMessage m where m.file.id = :fileId and (m.sender.userId = :user or m.receiver.userId = :user)")
    boolean mayRead(String fileId, String user);

    boolean existsByFileId(String fileId);

    @Modifying
    @Query("update ChatMessage m set m.senderHidden = true, m.changedAt = :now where m.sender.id = :me and m.receiver.id = :other and m.senderHidden = false")
    void hideSent(Long me, Long other, long now);

    @Modifying
    @Query("update ChatMessage m set m.receiverHidden = true, m.changedAt = :now where m.receiver.id = :me and m.sender.id = :other and m.receiverHidden = false")
    void hideReceived(Long me, Long other, long now);
}
