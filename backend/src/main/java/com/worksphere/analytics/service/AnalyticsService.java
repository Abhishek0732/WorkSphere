package com.worksphere.analytics.service;

import com.worksphere.analytics.dto.ProjectAnalyticsResponse;
import com.worksphere.analytics.dto.WorkspaceAnalyticsResponse;
import com.worksphere.project.entity.Project;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.project.repository.ProjectRepository;
import com.worksphere.project.service.ProjectService;
import com.worksphere.stage.entity.ProjectStage;
import com.worksphere.stage.repository.ProjectStageRepository;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.time.Instant;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AnalyticsService {

    private final ProjectRepository projectRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final ProjectStageRepository projectStageRepository;
    private final TaskRepository taskRepository;
    private final ProjectService projectService;
    private final WorkspaceAccessService workspaceAccessService;

    @Transactional(readOnly = true)
    public WorkspaceAnalyticsResponse getWorkspaceAnalytics(UUID workspaceId, UUID currentUserId) {
        workspaceAccessService.requireMembership(workspaceId, currentUserId);
        workspaceAccessService.requireActiveWorkspace(workspaceId);

        long totalProjects = projectRepository.countActiveByWorkspaceId(workspaceId);
        long totalMembers = workspaceMemberRepository.countByWorkspaceId(workspaceId);
        long totalTasks = taskRepository.countByWorkspaceId(workspaceId);

        Map<String, Long> statusMap = new LinkedHashMap<>();
        List<Object[]> statusCounts = taskRepository.countTasksByStatusForWorkspace(workspaceId);
        for (Object[] row : statusCounts) {
            String status = (String) row[0];
            Long count = (Long) row[1];
            statusMap.put(status, count);
        }

        long completed = taskRepository.countCompletedForWorkspace(workspaceId);
        long overdue = taskRepository.countOverdueForWorkspace(workspaceId, Instant.now());
        double completionRate = totalTasks > 0 ? (double) completed / totalTasks * 100.0 : 0.0;

        return new WorkspaceAnalyticsResponse(
                workspaceId,
                totalProjects,
                totalMembers,
                totalTasks,
                completed,
                overdue,
                Math.round(completionRate * 10.0) / 10.0,
                statusMap
        );
    }

    @Transactional(readOnly = true)
    public ProjectAnalyticsResponse getProjectAnalytics(UUID projectId, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);

        long totalTasks = taskRepository.countByProjectId(projectId);
        long totalMembers = projectMemberRepository.countByProjectId(projectId);

        Map<String, Long> statusMap = new LinkedHashMap<>();
        for (ProjectStage stage : projectStageRepository.findAllByProjectIdOrderByPositionAscCreatedAtAsc(projectId)) {
            statusMap.put(stage.getName(), 0L);
        }
        List<Object[]> statusCounts = taskRepository.countTasksByStatusForProject(projectId);
        for (Object[] row : statusCounts) {
            String status = (String) row[0];
            Long count = (Long) row[1];
            statusMap.put(status, count);
        }

        Map<TaskPriority, Long> priorityMap = initPriorityMap();
        List<Object[]> priorityCounts = taskRepository.countTasksByPriorityForProject(projectId);
        for (Object[] row : priorityCounts) {
            TaskPriority priority = (TaskPriority) row[0];
            Long count = (Long) row[1];
            priorityMap.put(priority, count);
        }

        Map<String, Long> assigneeMap = new LinkedHashMap<>();
        for (Object[] row : taskRepository.countTasksByAssigneeForProject(projectId)) {
            String assignee = (String) row[0];
            Long count = (Long) row[1];
            assigneeMap.put(assignee, count);
        }

        long completed = taskRepository.countCompletedForProject(projectId);
        long overdue = taskRepository.countOverdueForProject(projectId, Instant.now());
        double completionRate = totalTasks > 0 ? (double) completed / totalTasks * 100.0 : 0.0;

        return new ProjectAnalyticsResponse(
                projectId,
                totalTasks,
                completed,
                overdue,
                Math.round(completionRate * 10.0) / 10.0,
                totalMembers,
                statusMap,
                priorityMap,
                assigneeMap
        );
    }

    private Map<TaskPriority, Long> initPriorityMap() {
        Map<TaskPriority, Long> map = new EnumMap<>(TaskPriority.class);
        for (TaskPriority p : TaskPriority.values()) {
            map.put(p, 0L);
        }
        return map;
    }
}
