package com.worksphere.ai.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AiStoredMessageDto(
        UUID id,
        String role,
        String content,
        List<AiReferenceDto> references,
        Instant createdAt
) {
}
