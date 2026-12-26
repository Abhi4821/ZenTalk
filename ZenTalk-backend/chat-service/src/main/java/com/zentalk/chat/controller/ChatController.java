package com.zentalk.chat.controller;

import com.zentalk.chat.dto.ApiResponse;
import com.zentalk.chat.dto.ChatRequests;
import com.zentalk.chat.dto.ChatViews;
import com.zentalk.chat.entity.ChatFile;
import com.zentalk.chat.service.ChatService;
import com.zentalk.chat.service.FileService;
import com.zentalk.chat.websocket.Pusher;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.security.Principal;

@RestController
@RequestMapping("/api/v1/chat")
@RequiredArgsConstructor
public class ChatController {
    private final ChatService chat;
    private final FileService files;
    private final Pusher pusher;

    @GetMapping("/changes")
    public ApiResponse<ChatViews.Changes> changes(Principal me, @RequestParam(defaultValue = "0") long since,
                                                  @RequestParam(defaultValue = "") String after) {
        return ApiResponse.success(chat.changes(me.getName(), since, after));
    }

    @PostMapping("/messages")
    public ApiResponse<ChatViews.Message> send(Principal me, @Valid @RequestBody ChatRequests.Send r) {
        return done(chat.send(me.getName(), r));
    }

    @PutMapping("/messages/{id}")
    public ApiResponse<ChatViews.Message> edit(Principal me, @PathVariable String id, @Valid @RequestBody ChatRequests.Edit r) {
        return done(chat.edit(me.getName(), id, r.text()));
    }

    @DeleteMapping("/messages/{id}")
    public ApiResponse<ChatViews.Message> delete(Principal me, @PathVariable String id,
                                                 @RequestParam(defaultValue = "false") boolean everyone) {
        return done(everyone ? chat.deleteForEveryone(me.getName(), id) : chat.deleteForMe(me.getName(), id));
    }

    @PutMapping("/messages/{id}/reaction")
    public ApiResponse<ChatViews.Message> react(Principal me, @PathVariable String id, @Valid @RequestBody ChatRequests.React r) {
        return done(chat.react(me.getName(), id, r.emoji()));
    }

    @PostMapping("/status")
    public ApiResponse<Void> status(Principal me, @Valid @RequestBody ChatRequests.Status r) {
        pusher.send(chat.status(me.getName(), r));
        return ApiResponse.successMessage("Saved");
    }

    @DeleteMapping("/with/{userId}")
    public ApiResponse<Void> deleteChat(Principal me, @PathVariable String userId) {
        chat.deleteChat(me.getName(), userId);
        return ApiResponse.successMessage("Chat deleted");
    }

    @PostMapping(value = "/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ChatViews.File> upload(Principal me, @RequestParam("file") MultipartFile file) {
        return ApiResponse.success(files.save(me.getName(), file));
    }

    /** Always a download and never shown as a page, whatever the file claims to be. */
    @GetMapping("/files/{id}")
    public ResponseEntity<Resource> download(Principal me, @PathVariable String id) {
        ChatFile file = files.find(me.getName(), id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(file.getName(), StandardCharsets.UTF_8).build().toString())
                .body(new FileSystemResource(files.path(file)));
    }

    private ApiResponse<ChatViews.Message> done(ChatViews.Outcome outcome) {
        pusher.send(outcome.pushes());
        return ApiResponse.success(outcome.message());
    }
}
