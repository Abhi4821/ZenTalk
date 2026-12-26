package com.zentalk.chat.service;

import com.zentalk.chat.dto.ChatRequests;
import com.zentalk.chat.dto.ChatViews.*;
import com.zentalk.chat.entity.ChatFile;
import com.zentalk.chat.entity.ChatMessage;
import com.zentalk.chat.entity.User;
import com.zentalk.chat.exception.ChatException;
import com.zentalk.chat.repository.ChatFileRepository;
import com.zentalk.chat.repository.ChatMessageRepository;
import com.zentalk.chat.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.ArrayList;
import java.util.List;

/**
 * All rules of the chat. "me" is always the user of the login token.
 * Pushes are returned, not sent, so nobody hears about a change before it is saved.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ChatService {
    private static final int PAGE = 200;

    private final ChatMessageRepository messages;
    private final ChatFileRepository files;
    private final UserRepository users;
    private final FileService fileService;

    public Outcome send(String me, ChatRequests.Send r) {
        ChatMessage known = messages.findById(r.id()).orElse(null);
        if (known != null) {
            if (!known.isSender(me)) throw new ChatException(HttpStatus.FORBIDDEN, "This message belongs to someone else");
            return new Outcome(Message.of(known, me), List.of()); // sent twice
        }
        if (r.to().equals(me)) throw bad("You cannot write to yourself");
        User receiver = users.findByUserId(r.to()).filter(u -> !Boolean.FALSE.equals(u.getActive()))
                .orElseThrow(() -> new ChatException(HttpStatus.NOT_FOUND, "This person has no account any more"));
        User sender = user(me);

        boolean text = r.kind().equals("text"), place = r.kind().equals("place");
        ChatFile file = null;
        if (text && blank(r.text())) throw bad("The message is empty");
        if (place && r.place() == null) throw bad("The location is missing");
        if (!text && !place) {
            file = r.fileId() == null ? null : files.findById(r.fileId()).orElse(null);
            if (file == null || !file.getOwnerPk().equals(sender.getId()) || messages.existsByFileId(file.getId())) throw bad("The file is missing. Please send it again");
        }

        long now = System.currentTimeMillis();
        ChatMessage m = new ChatMessage();
        m.setId(r.id());
        m.setSender(sender);
        m.setReceiver(receiver);
        m.setKind(r.kind());
        m.setText(r.text());
        m.setReplyTo(r.replyTo());
        if (place) {
            m.setLat(r.place().lat());
            m.setLng(r.place().lng());
        }
        m.setFile(file);
        m.setEdited(r.edited());
        // Written while offline: keep that time, but never a time in the future.
        m.setCreatedAt(r.at() <= 0 ? now : Math.min(r.at(), now));
        m.setChangedAt(now);
        m = messages.save(m);
        return outcome(m, me, "message");
    }

    public Outcome edit(String me, String id, String text) {
        ChatMessage m = own(me, id);
        if (m.isDeleted()) throw bad("This message was deleted");
        if (m.getKind().equals("text") && blank(text)) throw bad("The message is empty");
        if (!text.equals(m.getText())) {
            m.setText(text);
            m.setEdited(true);
            m.touch();
        }
        return outcome(m, me, "change");
    }

    public Outcome deleteForEveryone(String me, String id) {
        ChatMessage m = own(me, id);
        if (!m.isDeleted()) {
            ChatFile file = m.getFile();
            m.setDeleted(true);
            m.setText(null);
            m.setReplyTo(null);
            m.setLat(null);
            m.setLng(null);
            m.setFile(null);
            m.setSenderReaction(null);
            m.setReceiverReaction(null);
            m.touch();
            if (file != null) {
                messages.flush();
                files.delete(file);
                String fileId = file.getId();
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() { fileService.remove(fileId); }
                });
            }
        }
        return outcome(m, me, "change");
    }

    public Outcome deleteForMe(String me, String id) {
        ChatMessage m = member(me, id);
        if (m.isSender(me)) m.setSenderHidden(true); else m.setReceiverHidden(true);
        m.touch();
        Message view = Message.of(m, me);
        return new Outcome(view, List.of(new Push(me, new Packet("change", view, null))));
    }

    public void deleteChat(String me, String other) {
        User mine = user(me);
        users.findByUserId(other).ifPresent(u -> {
            long now = System.currentTimeMillis();
            messages.hideSent(mine.getId(), u.getId(), now);
            messages.hideReceived(mine.getId(), u.getId(), now);
        });
    }

    public Outcome react(String me, String id, String emoji) {
        ChatMessage m = member(me, id);
        if (m.isDeleted()) throw bad("This message was deleted");
        String value = blank(emoji) ? null : emoji;
        if (m.isSender(me)) m.setSenderReaction(value); else m.setReceiverReaction(value);
        m.touch();
        return outcome(m, me, "change");
    }

    /** The receiver got or read messages. Ids of other people's messages are ignored. */
    public List<Push> status(String me, ChatRequests.Status r) {
        long now = System.currentTimeMillis();
        List<Push> pushes = new ArrayList<>();
        for (ChatMessage m : messages.received(me, r.ids())) {
            boolean read = r.status().equals("read");
            if (m.getReadAt() != null || (!read && m.getDeliveredAt() != null)) continue;
            if (m.getDeliveredAt() == null) m.setDeliveredAt(now);
            if (read) m.setReadAt(now);
            m.touch();
            pushes.addAll(both(m, "change"));
        }
        return pushes;
    }

    /** Everything that changed after the given point, oldest change first. */
    @Transactional(readOnly = true)
    public Changes changes(String me, long since, String after) {
        List<ChatMessage> found = messages.changes(me, since, after, Limit.of(PAGE + 1));
        boolean more = found.size() > PAGE;
        List<ChatMessage> page = more ? found.subList(0, PAGE) : found;
        ChatMessage last = page.isEmpty() ? null : page.get(page.size() - 1);
        return new Changes(page.stream().map(m -> Message.of(m, me)).toList(),
                last == null ? since : last.getChangedAt(), last == null ? after : last.getId(), more);
    }

    /* ---------- Helpers ---------- */
    private User user(String userId) {
        return users.findByUserId(userId).orElseThrow(() -> new ChatException(HttpStatus.UNAUTHORIZED, "Account not found"));
    }

    private ChatMessage member(String me, String id) {
        return messages.findById(id).filter(m -> m.isMember(me))
                .orElseThrow(() -> new ChatException(HttpStatus.NOT_FOUND, "Message not found"));
    }

    private ChatMessage own(String me, String id) {
        ChatMessage m = member(me, id);
        if (!m.isSender(me)) throw new ChatException(HttpStatus.FORBIDDEN, "Only the sender can do this");
        return m;
    }

    private static Outcome outcome(ChatMessage m, String me, String t) { return new Outcome(Message.of(m, me), both(m, t)); }

    /** Both people get it: the other person, and the sender's own other browsers. */
    private static List<Push> both(ChatMessage m, String t) {
        String from = m.getSender().getUserId(), to = m.getReceiver().getUserId();
        return List.of(new Push(to, new Packet(t, Message.of(m, to), null)), new Push(from, new Packet(t, Message.of(m, from), null)));
    }

    private static boolean blank(String s) { return s == null || s.isBlank(); }

    private static ChatException bad(String message) { return new ChatException(HttpStatus.BAD_REQUEST, message); }
}
