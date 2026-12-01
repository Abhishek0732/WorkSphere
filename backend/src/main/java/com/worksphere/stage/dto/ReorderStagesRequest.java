package com.worksphere.stage.dto;

import jakarta.validation.constraints.NotEmpty;
import java.util.List;
import java.util.UUID;

public record ReorderStagesRequest(
        @NotEmpty(message = "Stage IDs list cannot be empty")
        List<UUID> stageIds
) {
}
