package com.zentalk.chat.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.zentalk.chat.entity.ChatFile;
import com.zentalk.chat.entity.ChatMessage;
import com.zentalk.chat.entity.User;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** What the browser gets. */
public final class ChatViews {
    private ChatViews() { }

    public record Person(String userId, String name, String photo, String place) {
        static Person of(User u) {
            String place = Stream.of(u.getState() == null ? null : u.getState().getName(),
                            u.getCountry() == null ? null : u.getCountry().getName())
                    .filter(Objects::nonNull).collect(Collectors.joining(", "));
            return new Person(u.getUserId(), u.getName(), u.getProfilePhotoUrl() == null ? "" : u.getProfilePhotoUrl(), place);
        }
    }

    /** One message as one of its two people sees it. "person" is the other one. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Message(String id, String from, String to, long at, String kind, String text, String replyTo,
                          ChatRequests.Place place, String fileId, String name, long size, String type,
                          boolean edited, boolean deleted, boolean hidden, String status,
                          Map<String, String> reactions, long changedAt, Person person) {

        public static Message of(ChatMessage m, String viewer) {
            boolean mine = m.isSender(viewer);
            boolean hidden = mine ? m.isSenderHidden() : m.isReceiverHidden();
            boolean empty = hidden || m.isDeleted();
            String from = m.getSender().getUserId(), to = m.getReceiver().getUserId();
            Map<String, String> reactions = new HashMap<>();
            if (!empty && m.getSenderReaction() != null) reactions.put(from, m.getSenderReaction());
            if (!empty && m.getReceiverReaction() != null) reactions.put(to, m.getReceiverReaction());
            ChatFile file = empty ? null : m.getFile();
            return new Message(m.getId(), from, to, m.getCreatedAt(), m.getKind(),
                    empty || m.getText() == null ? "" : m.getText(), empty ? null : m.getReplyTo(),
                    empty || m.getLat() == null ? null : new ChatRequests.Place(m.getLat(), m.getLng()),
                    file == null ? null : file.getId(), file == null ? "" : file.getName(),
                    file == null ? 0 : file.getSize(), file == null ? "" : file.getType(),
                    m.isEdited(), m.isDeleted(), hidden,
                    m.getReadAt() != null ? "read" : m.getDeliveredAt() != null ? "delivered" : "sent",
                    reactions, m.getChangedAt(), Person.of(mine ? m.getReceiver() : m.getSender()));
        }
    }

    /** One page of changes. Ask again with since and after while "more" is true. */
    public record Changes(List<Message> messages, long since, String after, boolean more) { }

    public record File(String id, String name, String type, long size) { }

    /** Sent over the WebSocket: t is "message" (new), "change" or "typing". */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Packet(String t, Message message, String from) { }

    /** A packet and the user who gets it. */
    public record Push(String userId, Packet packet) { }

    /** Result of a change: the caller's own view, and what goes out to the browsers of both people. */
    public record Outcome(Message message, List<Push> pushes) { }
}
