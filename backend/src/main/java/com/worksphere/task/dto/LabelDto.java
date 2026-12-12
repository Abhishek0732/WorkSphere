package com.worksphere.task.dto;

import java.util.UUID;

public record LabelDto(
        UUID id,
        UUID projectId,
        String name,
        String color
) {
}
