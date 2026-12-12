package com.worksphere.task.dto;

import com.worksphere.task.enums.TaskPriority;
import java.util.UUID;

public record TaskDependencyDto(
        UUID taskId,
        String taskKey,
        String title,
        String status,
        boolean done,
        TaskPriority priority
) {
}
