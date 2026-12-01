package com.worksphere.notification.dto;

import java.time.Instant;
import java.util.UUID;

public record NotificationResponse(
        UUID id,
        String title,
        String message,
        String type,
        boolean read,
        UUID referenceId,
        Instant createdAt
) {
}
