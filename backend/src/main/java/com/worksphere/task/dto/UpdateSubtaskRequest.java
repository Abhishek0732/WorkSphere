package com.worksphere.task.dto;

import jakarta.validation.constraints.Size;

public record UpdateSubtaskRequest(
        @Size(max = 250, message = "Subtask title must be at most 250 characters")
        String title,
        Boolean completed
) {
}
