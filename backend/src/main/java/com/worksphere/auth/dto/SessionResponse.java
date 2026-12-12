package com.worksphere.auth.dto;

import java.time.Instant;
import java.util.UUID;

public record SessionResponse(
        UUID id,
        boolean current,
        Instant createdAt,
        Instant expiresAt
) {
}
