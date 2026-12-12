package com.worksphere.task.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;

public record ReorderTasksRequest(
        @NotNull(message = "stageId is required")
        UUID stageId,

        @NotEmpty(message = "taskIds list cannot be empty")
        List<UUID> taskIds
) {
}
