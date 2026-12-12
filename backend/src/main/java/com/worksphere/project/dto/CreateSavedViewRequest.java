package com.worksphere.project.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateSavedViewRequest(
        @NotBlank(message = "View name is required")
        @Size(max = 80, message = "View name must be at most 80 characters")
        String name,

        @NotBlank(message = "filtersJson is required")
        String filtersJson
) {
}
