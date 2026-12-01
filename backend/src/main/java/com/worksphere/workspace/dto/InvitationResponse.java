package com.worksphere.workspace.dto;

import com.worksphere.user.enums.Role;
import com.worksphere.workspace.enums.InvitationStatus;
import java.time.Instant;
import java.util.UUID;

public record InvitationResponse(
        UUID id,
        UUID workspaceId,
        String workspaceName,
        UUID invitedById,
        String invitedByName,
        String email,
        Role role,
        String token,
        InvitationStatus status,
        Instant expiresAt,
        Instant createdAt,
        Instant respondedAt
) {
}
