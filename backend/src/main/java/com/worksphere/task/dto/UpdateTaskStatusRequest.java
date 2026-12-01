package com.worksphere.task.dto;

import java.util.UUID;

public record UpdateTaskStatusRequest(
        UUID stageId,

        String status,

        Long version
) {
}
