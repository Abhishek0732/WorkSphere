package com.worksphere.task.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateSubtaskRequest(
        @NotBlank(message = "Subtask title is required")
        @Size(max = 250, message = "Subtask title must be at most 250 characters")
        String title
) {
}
