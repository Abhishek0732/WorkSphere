package com.worksphere.task.dto;

import com.worksphere.task.enums.TaskPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

public record CreateTaskRequest(
        @NotBlank(message = "Task title is required")
        @Size(min = 2, max = 200, message = "Task title must be between 2 and 200 characters")
        String title,

        @Size(max = 5000, message = "Task description must not exceed 5000 characters")
        String description,

        TaskPriority priority,

        Instant dueDate,

        UUID assigneeId,

        UUID stageId
) {
}
