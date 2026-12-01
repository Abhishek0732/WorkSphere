package com.worksphere.task.service;

import com.worksphere.common.dto.PagedResponse;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.notification.service.NotificationService;
import com.worksphere.project.entity.Project;
import com.worksphere.project.enums.ProjectMemberRole;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.project.service.ProjectService;
import com.worksphere.stage.entity.ProjectStage;
import com.worksphere.stage.repository.ProjectStageRepository;
import com.worksphere.task.dto.AssignTaskRequest;
import com.worksphere.task.dto.CreateTaskRequest;
import com.worksphere.task.dto.TaskResponse;
import com.worksphere.task.dto.UpdateTaskRequest;
import com.worksphere.task.dto.UpdateTaskStatusRequest;
import com.worksphere.task.entity.Task;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.mapper.TaskMapper;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TaskService {

    private final TaskRepository taskRepository;
    private final ProjectService projectService;
    private final ProjectStageRepository projectStageRepository;
    private final UserRepository userRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final WorkspaceAccessService workspaceAccessService;
    private final NotificationService notificationService;
    private final TaskMapper taskMapper;

    @Transactional
    public TaskResponse createTask(UUID projectId, CreateTaskRequest request, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);

        User creator = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        ProjectStage stage = resolveStageForCreate(projectId, request.stageId());

        User assignee = null;
        if (request.assigneeId() != null) {
            assignee = validateAndGetAssignee(project.getWorkspace().getId(), request.assigneeId());
        }

        Task task = Task.builder()
                .project(project)
                .stage(stage)
                .createdBy(creator)
                .assignee(assignee)
                .title(request.title().trim())
                .description(request.description() != null ? request.description().trim() : null)
                .status(stage.getName())
                .priority(request.priority() != null ? request.priority() : TaskPriority.MEDIUM)
                .dueDate(request.dueDate())
                .version(0L)
                .build();

        Task saved = taskRepository.saveAndFlush(task);
        if (assignee != null && !assignee.getId().equals(currentUserId)) {
            notificationService.sendNotification(
                    assignee,
                    creator.getName() + " assigned you to \"" + saved.getTitle() + "\"",
                    "Stage: " + saved.getStatus() + " • Project: " + project.getName(),
                    "TASK_ASSIGNED",
                    saved.getId()
            );
        }
        return taskMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public PagedResponse<TaskResponse> listProjectTasks(UUID projectId,
                                                        String status,
                                                        TaskPriority priority,
                                                        UUID currentUserId,
                                                        Pageable pageable) {
        Project project = projectService.requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);

        String normalizedStatus = (status != null && !status.isBlank()) ? status.trim() : null;
        Page<TaskResponse> page = taskRepository.findAllByProjectIdAndFilters(projectId, normalizedStatus, priority, pageable)
                .map(taskMapper::toResponse);
        return PagedResponse.from(page);
    }

    @Transactional(readOnly = true)
    public TaskResponse getTask(UUID taskId, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        workspaceAccessService.requireMembership(task.getProject().getWorkspace().getId(), currentUserId);
        return taskMapper.toResponse(task);
    }

    @Transactional
    public TaskResponse updateTask(UUID taskId, UpdateTaskRequest request, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        workspaceAccessService.requireMembership(task.getProject().getWorkspace().getId(), currentUserId);
        checkVersionConflict(task, request.version());

        String previousTitle = task.getTitle();
        String previousDescription = task.getDescription();
        TaskPriority previousPriority = task.getPriority();
        Instant previousDueDate = task.getDueDate();
        UUID previousStageId = task.getStage() != null ? task.getStage().getId() : null;
        String previousStatus = task.getStatus();

        task.setTitle(request.title().trim());
        task.setDescription(request.description() != null ? request.description().trim() : null);
        task.setPriority(request.priority());
        task.setDueDate(request.dueDate());

        UUID projectId = task.getProject().getId();
        if (request.stageId() != null) {
            ProjectStage stage = requireStageInProject(projectId, request.stageId());
            task.setStage(stage);
            task.setStatus(stage.getName());
        } else if (request.status() != null && !request.status().isBlank()) {
            projectStageRepository.findByProjectIdAndNameIgnoreCase(projectId, request.status().trim())
                    .ifPresent(stage -> {
                        task.setStage(stage);
                        task.setStatus(stage.getName());
                    });
        }

        Task saved = taskRepository.saveAndFlush(task);
        notifyAssigneeOnTaskUpdate(saved, currentUserId, previousTitle, previousDescription,
                previousPriority, previousDueDate, previousStageId, previousStatus);
        return taskMapper.toResponse(saved);
    }

    @Transactional
    public TaskResponse updateStatus(UUID taskId, UpdateTaskStatusRequest request, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        workspaceAccessService.requireMembership(task.getProject().getWorkspace().getId(), currentUserId);
        checkVersionConflict(task, request.version());

        UUID previousStageId = task.getStage() != null ? task.getStage().getId() : null;
        String previousStatus = task.getStatus();

        UUID projectId = task.getProject().getId();
        if (request.stageId() != null) {
            ProjectStage stage = requireStageInProject(projectId, request.stageId());
            task.setStage(stage);
            task.setStatus(stage.getName());
        } else if (request.status() != null && !request.status().isBlank()) {
            ProjectStage stage = projectStageRepository.findByProjectIdAndNameIgnoreCase(projectId, request.status().trim())
                    .orElseThrow(() -> new BadRequestException("Target stage not found in this project"));
            task.setStage(stage);
            task.setStatus(stage.getName());
        } else {
            throw new BadRequestException("Target stageId or status is required");
        }

        Task saved = taskRepository.saveAndFlush(task);
        notifyAssigneeOnStageChange(saved, currentUserId, previousStageId, previousStatus);
        return taskMapper.toResponse(saved);
    }

    @Transactional
    public TaskResponse assignTask(UUID taskId, AssignTaskRequest request, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        workspaceAccessService.requireMembership(task.getProject().getWorkspace().getId(), currentUserId);
        checkVersionConflict(task, request.version());

        UUID previousAssigneeId = task.getAssignee() != null ? task.getAssignee().getId() : null;
        User assignee = null;
        if (request.assigneeId() != null) {
            assignee = validateAndGetAssignee(task.getProject().getWorkspace().getId(), request.assigneeId());
        }

        task.setAssignee(assignee);
        Task saved = taskRepository.saveAndFlush(task);
        if (assignee != null
                && !assignee.getId().equals(currentUserId)
                && !assignee.getId().equals(previousAssigneeId)) {
            String actorName = resolveActorName(currentUserId);
            notificationService.sendNotification(
                    assignee,
                    actorName + " assigned you to \"" + saved.getTitle() + "\"",
                    "Stage: " + saved.getStatus() + " • Project: " + saved.getProject().getName(),
                    "TASK_ASSIGNED",
                    saved.getId()
            );
        }
        return taskMapper.toResponse(saved);
    }

    @Transactional
    public void deleteTask(UUID taskId, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        UUID workspaceId = task.getProject().getWorkspace().getId();
        WorkspaceMember wsMember = workspaceAccessService.requireMembership(workspaceId, currentUserId);

        boolean isCreator = task.getCreatedBy().getId().equals(currentUserId);
        boolean isWsAdmin = wsMember.getRole() == Role.WORKSPACE_ADMIN;
        boolean isProjManager = projectMemberRepository.findByProjectIdAndUserId(task.getProject().getId(), currentUserId)
                .map(pm -> pm.getRole() == ProjectMemberRole.MANAGER)
                .orElse(false);

        if (!isCreator && !isWsAdmin && !isProjManager) {
            throw new ForbiddenException("Only the task creator, project manager, or workspace admin can delete this task");
        }

        taskRepository.delete(task);
    }

    @Transactional(readOnly = true)
    public PagedResponse<TaskResponse> listMyTasks(String status,
                                                   TaskPriority priority,
                                                   String search,
                                                   UUID currentUserId,
                                                   Pageable pageable) {
        String normalizedStatus = (status != null && !status.isBlank()) ? status.trim() : null;
        String normalizedSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        Page<TaskResponse> page = taskRepository
                .findAllByAssigneeIdAndFilters(currentUserId, normalizedStatus, priority, normalizedSearch, pageable)
                .map(taskMapper::toResponse);
        return PagedResponse.from(page);
    }

    private ProjectStage resolveStageForCreate(UUID projectId, UUID stageId) {
        if (stageId != null) {
            return requireStageInProject(projectId, stageId);
        }
        List<ProjectStage> stages = projectStageRepository.findAllByProjectIdOrderByPositionAscCreatedAtAsc(projectId);
        if (stages.isEmpty()) {
            throw new BadRequestException("Please add at least one stage to the project before creating a task");
        }
        return stages.get(0);
    }

    private ProjectStage requireStageInProject(UUID projectId, UUID stageId) {
        return projectStageRepository.findByIdAndProjectId(stageId, projectId)
                .orElseThrow(() -> new BadRequestException("Stage does not belong to this project"));
    }

    private Task requireTaskWithDetails(UUID taskId) {
        return taskRepository.findByIdWithDetails(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
    }

    private User validateAndGetAssignee(UUID workspaceId, UUID assigneeId) {
        if (!workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, assigneeId)) {
            throw new BadRequestException("Assignee must be a member of the workspace");
        }
        return userRepository.findById(assigneeId)
                .orElseThrow(() -> new ResourceNotFoundException("Assignee not found"));
    }

    private void notifyAssigneeOnStageChange(Task saved, UUID actorId, UUID previousStageId, String previousStatus) {
        User assignee = saved.getAssignee();
        if (assignee == null || assignee.getId().equals(actorId)) {
            return;
        }
        UUID currentStageId = saved.getStage() != null ? saved.getStage().getId() : null;
        if (Objects.equals(previousStageId, currentStageId) && Objects.equals(previousStatus, saved.getStatus())) {
            return;
        }

        String actorName = resolveActorName(actorId);
        notificationService.sendNotification(
                assignee,
                actorName + " moved \"" + saved.getTitle() + "\" to " + saved.getStatus(),
                "Stage: " + previousStatus + " \u2192 " + saved.getStatus() + " \u2022 Project: " + saved.getProject().getName(),
                "TASK_STATUS_CHANGED",
                saved.getId()
        );
    }

    private void notifyAssigneeOnTaskUpdate(Task saved,
                                            UUID actorId,
                                            String previousTitle,
                                            String previousDescription,
                                            TaskPriority previousPriority,
                                            Instant previousDueDate,
                                            UUID previousStageId,
                                            String previousStatus) {
        User assignee = saved.getAssignee();
        if (assignee == null || assignee.getId().equals(actorId)) {
            return;
        }

        List<String> changes = new ArrayList<>();
        UUID currentStageId = saved.getStage() != null ? saved.getStage().getId() : null;
        boolean stageChanged = !Objects.equals(previousStageId, currentStageId)
                || !Objects.equals(previousStatus, saved.getStatus());

        if (stageChanged) {
            changes.add("Stage: " + previousStatus + " \u2192 " + saved.getStatus());
        }
        if (!Objects.equals(previousPriority, saved.getPriority())) {
            changes.add("Priority: " + previousPriority + " \u2192 " + saved.getPriority());
        }
        if (!Objects.equals(previousDueDate, saved.getDueDate())) {
            String formattedDue = saved.getDueDate() != null
                    ? DateTimeFormatter.ISO_LOCAL_DATE.withZone(ZoneOffset.UTC).format(saved.getDueDate())
                    : "Cleared";
            changes.add("Due date: " + formattedDue);
        }
        if (!Objects.equals(previousTitle, saved.getTitle())) {
            changes.add("Title updated");
        }
        if (!Objects.equals(previousDescription, saved.getDescription())) {
            changes.add("Description updated");
        }

        if (changes.isEmpty()) {
            return;
        }

        String actorName = resolveActorName(actorId);
        boolean onlyStageChanged = stageChanged && changes.size() == 1;
        String title = onlyStageChanged
                ? actorName + " moved \"" + saved.getTitle() + "\" to " + saved.getStatus()
                : actorName + " updated \"" + saved.getTitle() + "\"";
        String type = onlyStageChanged ? "TASK_STATUS_CHANGED" : "TASK_UPDATED";

        notificationService.sendNotification(
                assignee,
                title,
                String.join(" \u2022 ", changes) + " \u2022 Project: " + saved.getProject().getName(),
                type,
                saved.getId()
        );
    }

    private String resolveActorName(UUID actorId) {
        return userRepository.findById(actorId).map(User::getName).orElse("A teammate");
    }

    private void checkVersionConflict(Task task, Long requestVersion) {
        if (requestVersion != null && !Objects.equals(task.getVersion(), requestVersion)) {
            throw new ConflictException("Task has been updated by another user. Please refresh and try again.");
        }
    }
}
