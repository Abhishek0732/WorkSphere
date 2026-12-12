package com.worksphere.task.dto;

import java.util.UUID;

public record UpdateTaskStatusRequest(
        UUID stageId,

        String status,

        Long version,

        Integer targetPosition
) {
    public UpdateTaskStatusRequest(UUID stageId, String status, Long version) {
        this(stageId, status, version, null);
    }
}
