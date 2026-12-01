package com.worksphere.task.dto;

import java.util.UUID;

public record AssignTaskRequest(
        UUID assigneeId,

        Long version
) {
}
