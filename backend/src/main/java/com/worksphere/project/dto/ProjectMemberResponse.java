package com.worksphere.project.dto;

import com.worksphere.project.enums.ProjectMemberRole;
import java.time.Instant;
import java.util.UUID;

public record ProjectMemberResponse(
        UUID id,
        UUID projectId,
        UUID userId,
        String userName,
        String userEmail,
        String avatarUrl,
        ProjectMemberRole role,
        Instant joinedAt
) {
}
