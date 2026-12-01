package com.worksphere.stage.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateStageRequest(
        @NotBlank(message = "Stage name is required")
        @Size(min = 1, max = 100, message = "Stage name must be between 1 and 100 characters")
        String name,

        Boolean done
) {
}
