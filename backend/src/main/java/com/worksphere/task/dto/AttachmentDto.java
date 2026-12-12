package com.worksphere.task.dto;

import java.time.Instant;
import java.util.UUID;

public record AttachmentDto(
        UUID id,
        UUID taskId,
        UUID uploadedById,
        String uploadedByName,
        String fileName,
        String contentType,
        long fileSize,
        Instant createdAt
) {
}
