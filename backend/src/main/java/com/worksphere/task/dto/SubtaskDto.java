package com.worksphere.task.dto;

import java.time.Instant;
import java.util.UUID;

public record SubtaskDto(
        UUID id,
        UUID taskId,
        String title,
        boolean completed,
        int position,
        Instant createdAt
) {
}
