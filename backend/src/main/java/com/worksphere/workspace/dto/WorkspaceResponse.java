package com.worksphere.workspace.dto;

import com.worksphere.user.enums.Role;
import java.time.Instant;
import java.util.UUID;

public record WorkspaceResponse(
        UUID id,
        String name,
        String description,
        UUID ownerId,
        String ownerName,
        String ownerAvatarUrl,
        Role currentUserRole,
        Instant createdAt,
        Instant updatedAt
) {
}
