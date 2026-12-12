package com.worksphere.project.dto;

import com.worksphere.project.enums.ProjectMemberRole;
import jakarta.validation.constraints.NotNull;

public record UpdateProjectMemberRoleRequest(
        @NotNull(message = "Role is required")
        ProjectMemberRole role
) {
}
