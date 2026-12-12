package com.worksphere.analytics.dto;

import com.worksphere.task.enums.TaskPriority;
import java.util.Map;
import java.util.UUID;

public record ProjectAnalyticsResponse(
        UUID projectId,
        long totalTasks,
        long completedTasks,
        long overdueTasks,
        double completionRate,
        long totalMembers,
        Map<String, Long> tasksByStatus,
        Map<TaskPriority, Long> tasksByPriority,
        Map<String, Long> tasksByAssignee
) {
}
