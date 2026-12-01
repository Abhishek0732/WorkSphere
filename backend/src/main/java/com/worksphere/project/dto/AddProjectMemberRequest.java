package com.worksphere.project.dto;

import com.worksphere.project.enums.ProjectMemberRole;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record AddProjectMemberRequest(
        @NotNull(message = "User ID is required")
        UUID userId,

        @NotNull(message = "Project role is required")
        ProjectMemberRole role
) {
}
