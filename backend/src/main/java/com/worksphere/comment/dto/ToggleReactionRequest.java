package com.worksphere.comment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ToggleReactionRequest(
        @NotBlank(message = "Emoji is required")
        @Size(max = 16, message = "Emoji must be at most 16 characters")
        String emoji
) {
}
