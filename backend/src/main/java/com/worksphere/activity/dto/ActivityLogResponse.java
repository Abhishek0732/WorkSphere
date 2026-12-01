package com.worksphere.activity.dto;

import java.time.Instant;
import java.util.UUID;

public record ActivityLogResponse(
        UUID id,
        UUID workspaceId,
        UUID userId,
        String userName,
        String action,
        String entityType,
        UUID entityId,
        String details,
        Instant createdAt
) {
}
