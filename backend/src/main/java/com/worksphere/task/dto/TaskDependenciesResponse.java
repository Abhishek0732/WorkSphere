package com.worksphere.task.dto;

import java.util.List;

public record TaskDependenciesResponse(
        List<TaskDependencyDto> blockedBy,
        List<TaskDependencyDto> blocking
) {
}
