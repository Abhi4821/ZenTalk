package com.zenhas;

import org.springframework.ai.chat.messages.Message;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Recent messages, kept separately for every user and every character. Oldest conversations are dropped first. */
@Component
public class ConversationStore {

    private static final int MAX_CONVERSATIONS = 2000;

    private final int maxMessages;
    private final Map<String, List<Message>> conversations = new LinkedHashMap<>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, List<Message>> eldest) {
            return size() > MAX_CONVERSATIONS;
        }
    };

    public ConversationStore(@Value("${app.chat.history-messages}") int maxMessages) {
        this.maxMessages = maxMessages;
    }

    public synchronized List<Message> history(String userId, String characterId) {
        return new ArrayList<>(conversations.getOrDefault(key(userId, characterId), List.of()));
    }

    public synchronized void add(String userId, String characterId, Message question, Message answer) {
        List<Message> messages = conversations.computeIfAbsent(key(userId, characterId), k -> new ArrayList<>());
        messages.add(question);
        messages.add(answer);
        while (messages.size() > maxMessages) messages.subList(0, 2).clear();
    }

    public synchronized void clear(String userId, String characterId) {
        conversations.remove(key(userId, characterId));
    }

    private String key(String userId, String characterId) {
        return userId + "|" + characterId;
    }
}
