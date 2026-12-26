package com.zenhas;

/** One person the user can talk to. The persona text stays on the server. */
public record AiCharacter(
        String id, String name, String emoji, String role, String greeting,
        String voiceGender, double voicePitch, double voiceRate,
        String persona) {

    /** What the browser gets to see. */
    public record View(String id, String name, String emoji, String role, String greeting,
                       String voiceGender, double voicePitch, double voiceRate) {}

    public View view() {
        return new View(id, name, emoji, role, greeting, voiceGender, voicePitch, voiceRate);
    }
}
