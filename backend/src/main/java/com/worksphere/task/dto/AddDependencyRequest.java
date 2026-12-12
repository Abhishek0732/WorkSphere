package com.worksphere.task.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record AddDependencyRequest(
        @NotNull(message = "dependsOnTaskId is required")
        UUID dependsOnTaskId
) {
}
