package com.worksphere.task.dto;

import com.worksphere.task.enums.TaskPriority;
import java.time.Instant;
import java.util.UUID;

public record TaskResponse(
        UUID id,
        UUID projectId,
        String projectName,
        UUID stageId,
        boolean stageDone,
        String title,
        String description,
        String status,
        TaskPriority priority,
        Instant dueDate,
        UUID assigneeId,
        String assigneeName,
        String assigneeEmail,
        UUID createdById,
        String createdByName,
        Long version,
        Instant createdAt,
        Instant updatedAt
) {
}
