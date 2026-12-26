package com.zenhas;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api")
public class SummrizeController {

    private final SummrizeService summrizeService;
    private final CharacterService characterService;
    private final int maxLength;

    public SummrizeController(SummrizeService summrizeService, CharacterService characterService,
                              @Value("${app.chat.max-message-length}") int maxLength) {
        this.summrizeService = summrizeService;
        this.characterService = characterService;
        this.maxLength = maxLength;
    }

    @GetMapping
    public String home() {
        return "API is working";
    }

    @GetMapping("/characters")
    public List<AiCharacter.View> characters() {
        return characterService.all();
    }

    /** Plain text in, plain text out. */
    @PostMapping(value = "/chat", produces = MediaType.TEXT_PLAIN_VALUE + ";charset=UTF-8")
    public String chat(@RequestAttribute(AuthFilter.USER_ID) String userId,
                       @RequestParam(required = false) String character,
                       @RequestParam(defaultValue = "false") boolean voice,
                       @RequestBody String message) {
        return summrizeService.chat(userId, character, voice, checked(message));
    }

    /** "New chat": the character forgets this user's conversation. */
    @DeleteMapping("/chat")
    public void clear(@RequestAttribute(AuthFilter.USER_ID) String userId,
                      @RequestParam(required = false) String character) {
        summrizeService.clear(userId, character);
    }

    @PostMapping(value = "/summarize", produces = MediaType.TEXT_PLAIN_VALUE + ";charset=UTF-8")
    public String summarize(@RequestBody String ticket) {
        return summrizeService.summarize(checked(ticket));
    }

    private String checked(String text) {
        if (text.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message is empty");
        if (text.length() > maxLength)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message is too long");
        return text.trim();
    }
}
