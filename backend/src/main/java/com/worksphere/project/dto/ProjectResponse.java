package com.worksphere.project.dto;

import com.worksphere.project.enums.ProjectStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record ProjectResponse(
        UUID id,
        UUID workspaceId,
        String name,
        String projectKey,
        String description,
        ProjectStatus status,
        LocalDate startDate,
        LocalDate endDate,
        UUID managerId,
        String managerName,
        String managerAvatarUrl,
        Instant createdAt,
        Instant updatedAt
) {
}
