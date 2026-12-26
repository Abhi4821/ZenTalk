package com.zentalk.chat.service;

import com.zentalk.chat.dto.ChatViews;
import com.zentalk.chat.entity.ChatFile;
import com.zentalk.chat.entity.User;
import com.zentalk.chat.exception.ChatException;
import com.zentalk.chat.repository.ChatFileRepository;
import com.zentalk.chat.repository.ChatMessageRepository;
import com.zentalk.chat.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

/** Keeps the shared files on disk. The name on disk is always our own id, never a name from outside. */
@Slf4j
@Service
public class FileService {
    private static final long DAY = Duration.ofDays(1).toMillis();

    private final ChatFileRepository files;
    private final ChatMessageRepository messages;
    private final UserRepository users;
    private final Path folder;
    private final long maxBytes;

    public FileService(ChatFileRepository files, ChatMessageRepository messages, UserRepository users,
                       @Value("${chat.file-path}") String folder,
                       @Value("${chat.max-bytes-per-user}") long maxBytes) throws IOException {
        this.files = files;
        this.messages = messages;
        this.users = users;
        this.folder = Files.createDirectories(Path.of(folder).toAbsolutePath().normalize());
        this.maxBytes = maxBytes;
        log.info("Chat files are stored in {}", this.folder);
    }

    public ChatViews.File save(String userId, MultipartFile upload) {
        if (upload.isEmpty()) throw new ChatException(HttpStatus.BAD_REQUEST, "The file is empty");
        User owner = users.findByUserId(userId)
                .orElseThrow(() -> new ChatException(HttpStatus.UNAUTHORIZED, "Account not found"));
        if (files.usedBytes(owner.getId()) + upload.getSize() > maxBytes)
            throw new ChatException(HttpStatus.INSUFFICIENT_STORAGE, "Your space for shared files is full");

        String id = UUID.randomUUID().toString();
        Path target = folder.resolve(id);
        try (InputStream in = upload.getInputStream()) {
            Files.copy(in, target);
        } catch (IOException ex) {
            remove(id);
            log.error("Chat file could not be written", ex);
            throw new ChatException(HttpStatus.SERVICE_UNAVAILABLE, "The file could not be saved. Please try again");
        }
        ChatFile file = new ChatFile(id, owner.getId(), clean(upload.getOriginalFilename()),
                type(upload.getContentType()), upload.getSize(), System.currentTimeMillis());
        try {
            files.save(file);
        } catch (RuntimeException ex) {
            remove(id);
            throw ex;
        }
        return new ChatViews.File(id, file.getName(), file.getType(), file.getSize());
    }

    /** Only the two people of the message get the file. */
    public ChatFile find(String userId, String id) {
        if (messages.mayRead(id, userId)) {
            ChatFile file = files.findById(id).orElse(null);
            if (file != null && Files.isRegularFile(path(file))) return file;
        }
        throw new ChatException(HttpStatus.NOT_FOUND, "File not found");
    }

    public Path path(ChatFile file) { return folder.resolve(file.getId()); }

    public void remove(String id) {
        try {
            Files.deleteIfExists(folder.resolve(id));
        } catch (IOException ex) {
            log.warn("Chat file {} could not be removed now, the nightly cleaning tries again", id);
        }
    }

    /** Removes uploads that never became a message, and files of deleted messages or accounts. */
    @Transactional
    @Scheduled(cron = "0 30 3 * * *")
    public void clean() {
        long before = System.currentTimeMillis() - DAY;
        files.deleteAll(files.unused(before));
        files.flush();
        List<Path> old;
        try (Stream<Path> all = Files.list(folder)) {
            old = all.filter(p -> p.toFile().lastModified() < before && isOurs(p.getFileName().toString())).toList();
        } catch (IOException ex) {
            log.warn("Chat files could not be cleaned", ex);
            return;
        }
        for (Path p : old) if (!files.existsById(p.getFileName().toString())) remove(p.getFileName().toString());
    }

    private static boolean isOurs(String name) { return name.matches("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}"); }

    private static String clean(String name) {
        String safe = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        return safe.isEmpty() ? "file" : safe.length() > 200 ? safe.substring(safe.length() - 200) : safe;
    }

    private static String type(String type) {
        return type != null && type.length() <= 100 && type.matches("[\\w.+-]+/[\\w.+-]+(;.*)?") ? type : "application/octet-stream";
    }
}
