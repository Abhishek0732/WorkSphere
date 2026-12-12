package com.worksphere.ai.dto;

import java.time.Instant;
import java.util.UUID;

public record AiConversationSummaryDto(
        UUID id,
        String title,
        UUID workspaceId,
        UUID projectId,
        UUID taskId,
        Instant createdAt,
        Instant updatedAt
) {
}
