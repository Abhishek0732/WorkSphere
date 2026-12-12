package com.worksphere.project.dto;

import java.time.Instant;
import java.util.UUID;

public record SavedBoardViewDto(
        UUID id,
        UUID projectId,
        String name,
        String filtersJson,
        Instant createdAt
) {
}
