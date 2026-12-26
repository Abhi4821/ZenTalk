package com.zentalk.chat.repository;

import com.zentalk.chat.entity.ChatFile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface ChatFileRepository extends JpaRepository<ChatFile, String> {
    @Query("select coalesce(sum(f.size), 0) from ChatFile f where f.ownerPk = :owner")
    long usedBytes(Long owner);

    @Query("""
            select f from ChatFile f where f.createdAt < :before
            and not exists (select m.id from ChatMessage m where m.file.id = f.id)""")
    List<ChatFile> unused(long before);
}
