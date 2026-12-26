package com.zentalk.chat.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.util.List;

/** What the browser sends. */
public final class ChatRequests {
    private ChatRequests() { }

    public static final String ID = "[A-Za-z0-9-]{16,64}";
    public static final int TEXT = 8000;

    public record Place(@DecimalMin("-90") @DecimalMax("90") double lat,
                        @DecimalMin("-180") @DecimalMax("180") double lng) { }

    /** The browser creates the id, so sending the same message twice does no harm. */
    public record Send(@NotNull @Pattern(regexp = ID) String id,
                       @NotBlank @Size(max = 40) String to,
                       long at,
                       @NotNull @Pattern(regexp = "text|image|video|audio|voice|file|place") String kind,
                       @Size(max = TEXT) String text,
                       @Pattern(regexp = ID) String replyTo,
                       @Valid Place place,
                       @Size(max = 36) String fileId,
                       boolean edited) { }

    public record Edit(@NotNull @Size(max = TEXT) String text) { }

    /** An empty emoji removes the reaction. */
    public record React(@NotNull @Size(max = 16) String emoji) { }

    public record Status(@NotNull @Pattern(regexp = "delivered|read") String status,
                         @NotEmpty @Size(max = 500) List<@NotNull @Size(max = 64) String> ids) { }

    public record Typing(String to) { }
}
