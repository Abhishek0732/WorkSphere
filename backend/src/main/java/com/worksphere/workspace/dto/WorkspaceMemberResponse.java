package com.worksphere.workspace.dto;

import com.worksphere.user.enums.Role;
import java.time.Instant;
import java.util.UUID;

public record WorkspaceMemberResponse(
        UUID id,
        UUID userId,
        String name,
        String email,
        String avatarUrl,
        Role role,
        Instant joinedAt
) {
}
