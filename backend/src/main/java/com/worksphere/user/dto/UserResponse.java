package com.worksphere.user.dto;

import com.worksphere.user.enums.Role;
import com.worksphere.user.enums.UserStatus;
import java.time.Instant;
import java.util.UUID;

public record UserResponse(
        UUID id,
        String name,
        String email,
        Role role,
        UserStatus status,
        boolean emailVerified,
        String avatarUrl,
        Instant createdAt
) {
}
