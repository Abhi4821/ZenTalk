package com.zentalk.authservice.dto.request;
import com.zentalk.authservice.enums.Gender;
import jakarta.validation.constraints.*;

public record UpdateProfileRequest(
        @NotBlank @Size(max=100) @Pattern(regexp="[^<>\"\\p{Cntrl}]*", message="contains characters that are not allowed") String name,
        @NotNull Gender gender,
        @NotNull Long countryId,
        @NotNull Long stateId,
        @NotNull Long cityId
) {}
