package com.worksphere.analytics.dto;

import java.util.Map;
import java.util.UUID;

public record WorkspaceAnalyticsResponse(
        UUID workspaceId,
        long totalProjects,
        long totalMembers,
        long totalTasks,
        long completedTasks,
        long overdueTasks,
        double completionRate,
        Map<String, Long> tasksByStatus
) {
}
