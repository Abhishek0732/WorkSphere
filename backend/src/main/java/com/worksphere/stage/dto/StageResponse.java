package com.worksphere.stage.dto;

import java.time.Instant;
import java.util.UUID;

public record StageResponse(
        UUID id,
        UUID projectId,
        String name,
        int position,
        boolean done,
        Instant createdAt,
        Instant updatedAt
) {
}
