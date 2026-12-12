package com.worksphere.task.dto;

import com.worksphere.task.enums.TaskPriority;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record TaskResponse(
        UUID id,
        UUID projectId,
        String projectName,
        String taskKey,
        UUID stageId,
        boolean stageDone,
        int position,
        String title,
        String description,
        String status,
        TaskPriority priority,
        Instant dueDate,
        UUID assigneeId,
        String assigneeName,
        String assigneeEmail,
        String assigneeAvatarUrl,
        UUID createdById,
        String createdByName,
        String createdByAvatarUrl,
        Long version,
        long subtaskCount,
        long completedSubtaskCount,
        long attachmentCount,
        long watcherCount,
        boolean watching,
        long blockedByCount,
        long blockingCount,
        List<LabelDto> labels,
        boolean deleted,
        Instant deletedAt,
        Instant createdAt,
        Instant updatedAt
) {
}
