package com.worksphere.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Prior conversation turn passed to give multi-turn context to the AI assistant.
 */
public record AiChatMessageDto(
        @NotBlank(message = "Message role is required")
        @Size(max = 20, message = "Message role must be at most 20 characters")
        String role,

        @NotBlank(message = "Message content is required")
        @Size(max = 4000, message = "Message content must be at most 4000 characters")
        String content
) {
}
