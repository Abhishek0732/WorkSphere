package com.worksphere.ai.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/**
 * Natural-language query submitted to the WorkSphere AI assistant with optional active UI context.
 */
public record AiQueryRequest(
        @NotBlank(message = "Please enter a question")
        @Size(max = 1000, message = "Question must be at most 1000 characters")
        String question,

        UUID workspaceId,
        UUID projectId,
        UUID taskId,

        @Valid
        @Size(max = 10, message = "Conversation history is limited to the last 10 messages")
        List<AiChatMessageDto> history,

        UUID conversationId
) {
    public AiQueryRequest(String question,
                          UUID workspaceId,
                          UUID projectId,
                          UUID taskId,
                          List<AiChatMessageDto> history) {
        this(question, workspaceId, projectId, taskId, history, null);
    }
}
