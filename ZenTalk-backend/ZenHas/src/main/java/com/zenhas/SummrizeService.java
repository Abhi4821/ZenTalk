package com.zenhas;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class SummrizeService {

    private static final String SUMMARY_RULES = """
            Summarize the customer support ticket the user sends.

            STRICT OUTPUT RULES:
            - Return exactly 2 lines.
            - Use normal spaces between all words.
            - Do NOT use Markdown.
            - Do NOT use **, *, #, -, bullets, numbering, or quotes.
            - Do NOT add any introduction or explanation.
            - Line 1 must describe the main problem.
            - Line 2 must describe what the customer wants.
            """;

    private final ChatClient chatClient;
    private final CharacterService characters;
    private final ConversationStore conversations;

    public SummrizeService(ChatClient.Builder builder, CharacterService characters, ConversationStore conversations) {
        this.chatClient = builder.build();
        this.characters = characters;
        this.conversations = conversations;
    }

    public String summarize(String ticket) {
        String result = ask(List.of(new SystemMessage(SUMMARY_RULES), new UserMessage(ticket)));
        String[] lines = result.split("\\R+");
        return lines.length >= 2 ? lines[0].trim() + "\n" + lines[1].trim() : result;
    }

    public String chat(String userId, String characterId, boolean voice, String text) {
        AiCharacter character = characters.get(characterId);
        UserMessage question = new UserMessage(text);

        List<Message> messages = new ArrayList<>();
        messages.add(new SystemMessage(characters.systemPrompt(character, voice)));
        messages.addAll(conversations.history(userId, character.id()));
        messages.add(question);

        String answer = ask(messages);
        // Saved only after success, so a failed request leaves no half conversation.
        conversations.add(userId, character.id(), question, new AssistantMessage(answer));
        return answer;
    }

    public void clear(String userId, String characterId) {
        conversations.clear(userId, characters.get(characterId).id());
    }

    private String ask(List<Message> messages) {
        String answer = chatClient.prompt().messages(messages).call().content();
        if (answer == null || answer.isBlank()) throw new IllegalStateException("The AI model returned no text");
        return answer.replace("**", "").trim();
    }
}
