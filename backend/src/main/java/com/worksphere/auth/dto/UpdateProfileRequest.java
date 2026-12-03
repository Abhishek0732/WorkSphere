package com.worksphere.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @NotBlank(message = "Name is required")
        @Size(min = 2, max = 100, message = "Name must be between 2 and 100 characters")
        String name,

        String avatarUrl,

        Boolean removeAvatar
) {
    public UpdateProfileRequest(String name) {
        this(name, null, null);
    }
}
