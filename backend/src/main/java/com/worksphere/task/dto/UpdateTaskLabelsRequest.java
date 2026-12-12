package com.worksphere.task.dto;

import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;

public record UpdateTaskLabelsRequest(
        @NotNull(message = "labelIds list is required")
        List<UUID> labelIds
) {
}
