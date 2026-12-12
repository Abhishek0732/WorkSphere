package com.worksphere.task.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateLabelRequest(
        @NotBlank(message = "Label name is required")
        @Size(max = 50, message = "Label name must be at most 50 characters")
        String name,

        @Size(max = 30, message = "Label color must be at most 30 characters")
        String color
) {
}
