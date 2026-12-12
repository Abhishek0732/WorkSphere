package com.worksphere.task.service;

import com.worksphere.activity.dto.ActivityLogResponse;
import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.notification.service.NotificationService;
import com.worksphere.project.entity.Project;
import com.worksphere.project.enums.ProjectMemberRole;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.project.repository.ProjectRepository;
import com.worksphere.project.service.ProjectService;
import com.worksphere.project.service.ProjectWriteAccessService;
import com.worksphere.realtime.service.RealtimeEventService;
import com.worksphere.stage.entity.ProjectStage;
import com.worksphere.stage.repository.ProjectStageRepository;
import com.worksphere.task.dto.AssignTaskRequest;
import com.worksphere.task.dto.CreateTaskRequest;
import com.worksphere.task.dto.LabelDto;
import com.worksphere.task.dto.ReorderTasksRequest;
import com.worksphere.task.dto.TaskResponse;
import com.worksphere.task.dto.UpdateTaskRequest;
import com.worksphere.task.dto.UpdateTaskStatusRequest;
import com.worksphere.task.entity.Task;
import com.worksphere.task.entity.TaskLabel;
import com.worksphere.task.entity.TaskWatcher;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.mapper.TaskMapper;
import com.worksphere.task.repository.TaskAttachmentRepository;
import com.worksphere.task.repository.TaskDependencyRepository;
import com.worksphere.task.repository.TaskLabelRepository;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.task.repository.TaskSubtaskRepository;
import com.worksphere.task.repository.TaskWatcherRepository;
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
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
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

    @Autowired(required = false)
    private ProjectRepository projectRepository;
    @Autowired(required = false)
    private TaskSubtaskRepository subtaskRepository;
    @Autowired(required = false)
    private TaskLabelRepository taskLabelRepository;
    @Autowired(required = false)
    private TaskAttachmentRepository attachmentRepository;
    @Autowired(required = false)
    private TaskWatcherRepository watcherRepository;
    @Autowired(required = false)
    private TaskDependencyRepository dependencyRepository;
    @Autowired(required = false)
    private ActivityLogService activityLogService;
    @Autowired(required = false)
    private RealtimeEventService realtimeEventService;
    @Autowired(required = false)
    private ProjectWriteAccessService projectWriteAccessService;

    @Transactional
    public TaskResponse createTask(UUID projectId, CreateTaskRequest request, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        requireTaskWriteAccess(projectId, project.getWorkspace().getId(), currentUserId);

        User creator = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        ProjectStage stage = resolveStageForCreate(projectId, request.stageId());

        User assignee = null;
        if (request.assigneeId() != null) {
            assignee = validateAndGetAssignee(project.getWorkspace().getId(), request.assigneeId());
        }

        String taskKey = allocateTaskKey(project);
        int nextPos = taskRepository.findMaxPositionByStageId(stage.getId()) + 1;

        Task task = Task.builder()
                .project(project)
                .stage(stage)
                .createdBy(creator)
                .assignee(assignee)
                .title(request.title().trim())
                .taskKey(taskKey)
                .description(request.description() != null ? request.description().trim() : null)
                .status(stage.getName())
                .priority(request.priority() != null ? request.priority() : TaskPriority.MEDIUM)
                .dueDate(request.dueDate())
                .dueReminderSent(false)
                .position(nextPos)
                .deleted(false)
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

        recordTaskActivity(saved, creator.getId(), "CREATED_TASK",
                "Created task \"" + saved.getTitle() + "\" in " + saved.getStatus());
        broadcastBoardUpdate(project.getWorkspace().getId(), projectId, saved.getId(), "TASK_CREATED");

        return enrichSingle(saved, currentUserId);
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
        Page<Task> entityPage = taskRepository.findAllByProjectIdAndFilters(projectId, normalizedStatus, priority, pageable);
        return enrichPage(entityPage, currentUserId);
    }

    @Transactional(readOnly = true)
    public TaskResponse getTask(UUID taskId, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        workspaceAccessService.requireMembership(task.getProject().getWorkspace().getId(), currentUserId);
        return enrichSingle(task, currentUserId);
    }

    @Transactional
    public TaskResponse updateTask(UUID taskId, UpdateTaskRequest request, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        requireTaskWriteAccess(task.getProject().getId(), task.getProject().getWorkspace().getId(), currentUserId);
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
        if (!Objects.equals(previousDueDate, request.dueDate())) {
            task.setDueReminderSent(false);
        }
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
        List<String> changes = collectChanges(saved, previousTitle, previousDescription,
                previousPriority, previousDueDate, previousStageId, previousStatus);
        if (!changes.isEmpty()) {
            recordTaskActivity(saved, currentUserId, "UPDATED_TASK", String.join(" • ", changes));
        }
        notifyStakeholdersOnTaskUpdate(saved, currentUserId, previousStageId, previousStatus, changes);
        broadcastBoardUpdate(saved.getProject().getWorkspace().getId(), projectId, saved.getId(), "TASK_UPDATED");

        return enrichSingle(saved, currentUserId);
    }

    @Transactional
    public TaskResponse updateStatus(UUID taskId, UpdateTaskStatusRequest request, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        requireTaskWriteAccess(task.getProject().getId(), task.getProject().getWorkspace().getId(), currentUserId);
        checkVersionConflict(task, request.version());

        UUID previousStageId = task.getStage() != null ? task.getStage().getId() : null;
        String previousStatus = task.getStatus();

        UUID projectId = task.getProject().getId();
        ProjectStage targetStage;
        if (request.stageId() != null) {
            targetStage = requireStageInProject(projectId, request.stageId());
        } else if (request.status() != null && !request.status().isBlank()) {
            targetStage = projectStageRepository.findByProjectIdAndNameIgnoreCase(projectId, request.status().trim())
                    .orElseThrow(() -> new BadRequestException("Target stage not found in this project"));
        } else {
            throw new BadRequestException("Target stageId or status is required");
        }

        boolean stageChanged = !Objects.equals(previousStageId, targetStage.getId());
        task.setStage(targetStage);
        task.setStatus(targetStage.getName());

        if (request.targetPosition() != null) {
            repositionTaskInStage(projectId, targetStage.getId(), task, request.targetPosition());
        } else if (stageChanged) {
            task.setPosition(taskRepository.findMaxPositionByStageId(targetStage.getId()) + 1);
        }

        Task saved = taskRepository.saveAndFlush(task);
        if (stageChanged || !Objects.equals(previousStatus, saved.getStatus())) {
            recordTaskActivity(saved, currentUserId, "MOVED_TASK",
                    "Moved stage from " + previousStatus + " to " + saved.getStatus());
        }
        notifyAssigneeOnStageChange(saved, currentUserId, previousStageId, previousStatus);
        broadcastBoardUpdate(saved.getProject().getWorkspace().getId(), projectId, saved.getId(), "TASK_MOVED");

        return enrichSingle(saved, currentUserId);
    }

    @Transactional
    public void reorderTasks(UUID projectId, ReorderTasksRequest request, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        requireTaskWriteAccess(projectId, project.getWorkspace().getId(), currentUserId);
        requireStageInProject(projectId, request.stageId());

        List<Task> stageTasks = taskRepository.findActiveByProjectIdAndStageIdOrdered(projectId, request.stageId());
        Map<UUID, Task> byId = new HashMap<>();
        for (Task t : stageTasks) {
            byId.put(t.getId(), t);
        }

        List<Task> reordered = new ArrayList<>(stageTasks.size());
        Set<UUID> placed = new HashSet<>();
        for (UUID taskId : request.taskIds()) {
            Task matched = byId.get(taskId);
            if (matched == null) {
                throw new BadRequestException("Task does not belong to target stage");
            }
            if (placed.add(taskId)) {
                reordered.add(matched);
            }
        }
        // Keep any hidden/filtered tasks in this stage in their relative order afterwards
        for (Task remaining : stageTasks) {
            if (placed.add(remaining.getId())) {
                reordered.add(remaining);
            }
        }

        for (int i = 0; i < reordered.size(); i++) {
            reordered.get(i).setPosition(i);
        }
        taskRepository.saveAllAndFlush(reordered);
        if (!reordered.isEmpty()) {
            broadcastBoardUpdate(project.getWorkspace().getId(), projectId, reordered.get(0).getId(), "TASK_REORDERED");
        }
    }

    @Transactional
    public TaskResponse assignTask(UUID taskId, AssignTaskRequest request, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        requireTaskWriteAccess(task.getProject().getId(), task.getProject().getWorkspace().getId(), currentUserId);
        checkVersionConflict(task, request.version());

        UUID previousAssigneeId = task.getAssignee() != null ? task.getAssignee().getId() : null;
        User assignee = null;
        if (request.assigneeId() != null) {
            assignee = validateAndGetAssignee(task.getProject().getWorkspace().getId(), request.assigneeId());
        }

        task.setAssignee(assignee);
        Task saved = taskRepository.saveAndFlush(task);
        if (!Objects.equals(previousAssigneeId, assignee != null ? assignee.getId() : null)) {
            recordTaskActivity(saved, currentUserId, "ASSIGNED_TASK",
                    assignee != null ? "Assigned to " + assignee.getName() : "Cleared task assignee");
        }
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
        broadcastBoardUpdate(saved.getProject().getWorkspace().getId(), saved.getProject().getId(),
                saved.getId(), "TASK_ASSIGNED");

        return enrichSingle(saved, currentUserId);
    }

    @Transactional
    public void deleteTask(UUID taskId, UUID currentUserId) {
        Task task = requireTaskWithDetails(taskId);
        UUID workspaceId = task.getProject().getWorkspace().getId();
        UUID projectId = task.getProject().getId();
        requireManagePermission(task, projectId, workspaceId, currentUserId, "delete");

        task.setDeleted(true);
        task.setDeletedAt(Instant.now());
        taskRepository.saveAndFlush(task);
        recordTaskActivity(task, currentUserId, "DELETED_TASK", "Moved task \"" + task.getTitle() + "\" to trash");
        broadcastBoardUpdate(workspaceId, projectId, taskId, "TASK_DELETED");
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> listDeletedTasks(UUID projectId, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);
        return enrichList(taskRepository.findAllDeletedByProjectId(projectId), currentUserId);
    }

    @Transactional
    public TaskResponse restoreTask(UUID taskId, UUID currentUserId) {
        Task task = taskRepository.findByIdIncludingDeletedWithDetails(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        UUID workspaceId = task.getProject().getWorkspace().getId();
        UUID projectId = task.getProject().getId();
        requireManagePermission(task, projectId, workspaceId, currentUserId, "restore");

        if (!task.isDeleted()) {
            return enrichSingle(task, currentUserId);
        }

        ProjectStage stage = task.getStage();
        if (stage == null || projectStageRepository.findByIdAndProjectId(stage.getId(), projectId).isEmpty()) {
            stage = resolveStageForCreate(projectId, null);
            task.setStage(stage);
            task.setStatus(stage.getName());
        }
        task.setDeleted(false);
        task.setDeletedAt(null);
        task.setPosition(taskRepository.findMaxPositionByStageId(stage.getId()) + 1);
        Task saved = taskRepository.saveAndFlush(task);
        recordTaskActivity(saved, currentUserId, "RESTORED_TASK", "Restored task \"" + saved.getTitle() + "\" from trash");
        broadcastBoardUpdate(workspaceId, projectId, taskId, "TASK_RESTORED");
        return enrichSingle(saved, currentUserId);
    }

    @Transactional
    public void permanentlyDeleteTask(UUID taskId, UUID currentUserId) {
        Task task = taskRepository.findByIdIncludingDeletedWithDetails(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        UUID workspaceId = task.getProject().getWorkspace().getId();
        UUID projectId = task.getProject().getId();
        requireManagePermission(task, projectId, workspaceId, currentUserId, "permanently delete");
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
        Page<Task> entityPage = taskRepository.findAllByAssigneeIdAndFilters(
                currentUserId, normalizedStatus, priority, normalizedSearch, pageable);
        return enrichPage(entityPage, currentUserId);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ActivityLogResponse> listTaskActivities(UUID taskId,
                                                                 UUID currentUserId,
                                                                 Pageable pageable) {
        Task task = requireTaskWithDetails(taskId);
        UUID workspaceId = task.getProject().getWorkspace().getId();
        if (activityLogService == null) {
            workspaceAccessService.requireMembership(workspaceId, currentUserId);
            return new PagedResponse<>(List.of(), pageable.getPageNumber(), pageable.getPageSize(), 0, 0, true);
        }
        return activityLogService.listEntityActivities(workspaceId, taskId, currentUserId, pageable);
    }

    public String allocateTaskKey(Project project) {
        if (project == null) {
            return null;
        }
        String prefix = (project.getProjectKey() != null && !project.getProjectKey().isBlank())
                ? project.getProjectKey()
                : Project.deriveProjectKey(project.getName());
        int nextSeq = project.getTaskSeq() + 1;
        project.setProjectKey(prefix);
        project.setTaskSeq(nextSeq);
        if (projectRepository != null) {
            projectRepository.save(project);
        }
        return prefix + "-" + nextSeq;
    }

    public TaskResponse enrichSingle(Task task, UUID currentUserId) {
        return enrichList(List.of(task), currentUserId).get(0);
    }

    private PagedResponse<TaskResponse> enrichPage(Page<Task> page, UUID currentUserId) {
        if (page.isEmpty()) {
            return PagedResponse.from(page.map(taskMapper::toResponse));
        }
        List<TaskResponse> enriched = enrichList(page.getContent(), currentUserId);
        return new PagedResponse<>(
                enriched,
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.isLast()
        );
    }

    private List<TaskResponse> enrichList(List<Task> tasks, UUID currentUserId) {
        if (tasks.isEmpty()) {
            return List.of();
        }
        List<UUID> taskIds = tasks.stream().map(Task::getId).toList();

        Map<UUID, long[]> subtaskStats = new HashMap<>();
        if (subtaskRepository != null) {
            for (Object[] row : subtaskRepository.countByTaskIds(taskIds)) {
                subtaskStats.put((UUID) row[0], new long[]{((Number) row[1]).longValue(), ((Number) row[2]).longValue()});
            }
        }

        Map<UUID, List<LabelDto>> labelsByTask = new HashMap<>();
        if (taskLabelRepository != null) {
            for (TaskLabel tl : taskLabelRepository.findAllByTaskIdsWithLabel(taskIds)) {
                labelsByTask.computeIfAbsent(tl.getTaskId(), k -> new ArrayList<>())
                        .add(new LabelDto(
                                tl.getLabel().getId(),
                                tl.getLabel().getProject().getId(),
                                tl.getLabel().getName(),
                                tl.getLabel().getColor()
                        ));
            }
        }

        Map<UUID, Long> attachCounts = new HashMap<>();
        if (attachmentRepository != null) {
            for (Object[] row : attachmentRepository.countByTaskIds(taskIds)) {
                attachCounts.put((UUID) row[0], ((Number) row[1]).longValue());
            }
        }

        Map<UUID, Set<UUID>> watchersByTask = new HashMap<>();
        if (watcherRepository != null) {
            for (Object[] row : watcherRepository.findWatcherUserIdsByTaskIds(taskIds)) {
                watchersByTask.computeIfAbsent((UUID) row[0], k -> new HashSet<>()).add((UUID) row[1]);
            }
        }

        Map<UUID, Long> blockedByCounts = new HashMap<>();
        Map<UUID, Long> blockingCounts = new HashMap<>();
        if (dependencyRepository != null) {
            for (Object[] row : dependencyRepository.countOpenBlockersByTaskIds(taskIds)) {
                blockedByCounts.put((UUID) row[0], ((Number) row[1]).longValue());
            }
            for (Object[] row : dependencyRepository.countBlockingByTaskIds(taskIds)) {
                blockingCounts.put((UUID) row[0], ((Number) row[1]).longValue());
            }
        }

        List<TaskResponse> result = new ArrayList<>(tasks.size());
        for (Task task : tasks) {
            long[] st = subtaskStats.getOrDefault(task.getId(), new long[]{0L, 0L});
            Set<UUID> watchers = watchersByTask.getOrDefault(task.getId(), Set.of());
            result.add(taskMapper.toResponse(
                    task,
                    st[0],
                    st[1],
                    attachCounts.getOrDefault(task.getId(), 0L),
                    watchers.size(),
                    currentUserId != null && watchers.contains(currentUserId),
                    blockedByCounts.getOrDefault(task.getId(), 0L),
                    blockingCounts.getOrDefault(task.getId(), 0L),
                    labelsByTask.getOrDefault(task.getId(), List.of())
            ));
        }
        return result;
    }

    private void repositionTaskInStage(UUID projectId, UUID stageId, Task movingTask, int requestedPosition) {
        List<Task> existing = new ArrayList<>(taskRepository.findActiveByProjectIdAndStageIdOrdered(projectId, stageId));
        existing.removeIf(t -> t.getId().equals(movingTask.getId()));
        int clampedIndex = Math.max(0, Math.min(requestedPosition, existing.size()));
        existing.add(clampedIndex, movingTask);
        for (int i = 0; i < existing.size(); i++) {
            existing.get(i).setPosition(i);
        }
        taskRepository.saveAll(existing);
    }

    private void requireManagePermission(Task task,
                                         UUID projectId,
                                         UUID workspaceId,
                                         UUID currentUserId,
                                         String action) {
        WorkspaceMember wsMember = workspaceAccessService.requireMembership(workspaceId, currentUserId);
        boolean isCreator = task.getCreatedBy().getId().equals(currentUserId);
        boolean isWsAdmin = wsMember.getRole() == Role.WORKSPACE_ADMIN;
        boolean isProjManager = projectMemberRepository.findByProjectIdAndUserId(projectId, currentUserId)
                .map(pm -> pm.getRole() == ProjectMemberRole.MANAGER)
                .orElse(false);

        if (!isCreator && !isWsAdmin && !isProjManager) {
            throw new ForbiddenException(
                    "Only the task creator, project manager, or workspace admin can " + action + " this task");
        }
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
        UUID currentStageId = saved.getStage() != null ? saved.getStage().getId() : null;
        if (Objects.equals(previousStageId, currentStageId) && Objects.equals(previousStatus, saved.getStatus())) {
            return;
        }
        String actorName = resolveActorName(actorId);
        String title = actorName + " moved \"" + saved.getTitle() + "\" to " + saved.getStatus();
        String msg = "Stage: " + previousStatus + " \u2192 " + saved.getStatus()
                + " \u2022 Project: " + saved.getProject().getName();
        notifyAssigneeAndWatchers(saved, actorId, title, msg, "TASK_STATUS_CHANGED");
    }

    private List<String> collectChanges(Task saved,
                                        String previousTitle,
                                        String previousDescription,
                                        TaskPriority previousPriority,
                                        Instant previousDueDate,
                                        UUID previousStageId,
                                        String previousStatus) {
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
        return changes;
    }

    private void notifyStakeholdersOnTaskUpdate(Task saved,
                                                UUID actorId,
                                                UUID previousStageId,
                                                String previousStatus,
                                                List<String> changes) {
        if (changes.isEmpty()) {
            return;
        }
        UUID currentStageId = saved.getStage() != null ? saved.getStage().getId() : null;
        boolean stageChanged = !Objects.equals(previousStageId, currentStageId)
                || !Objects.equals(previousStatus, saved.getStatus());
        String actorName = resolveActorName(actorId);
        boolean onlyStageChanged = stageChanged && changes.size() == 1;
        String title = onlyStageChanged
                ? actorName + " moved \"" + saved.getTitle() + "\" to " + saved.getStatus()
                : actorName + " updated \"" + saved.getTitle() + "\"";
        String type = onlyStageChanged ? "TASK_STATUS_CHANGED" : "TASK_UPDATED";
        String msg = String.join(" \u2022 ", changes) + " \u2022 Project: " + saved.getProject().getName();
        notifyAssigneeAndWatchers(saved, actorId, title, msg, type);
    }

    private void notifyAssigneeAndWatchers(Task task, UUID actorId, String title, String message, String type) {
        Set<UUID> notified = new HashSet<>();
        if (actorId != null) {
            notified.add(actorId);
        }

        User assignee = task.getAssignee();
        if (assignee != null && notified.add(assignee.getId())) {
            notificationService.sendNotification(assignee, title, message, type, task.getId());
        }

        if (watcherRepository != null) {
            for (TaskWatcher watcher : watcherRepository.findAllByTaskIdWithUser(task.getId())) {
                User watcherUser = watcher.getUser();
                if (watcherUser != null && notified.add(watcherUser.getId())) {
                    notificationService.sendNotification(watcherUser, title, message, "TASK_WATCHER", task.getId());
                }
            }
        }
    }

    private String resolveActorName(UUID actorId) {
        return userRepository.findById(actorId).map(User::getName).orElse("A teammate");
    }

    private void recordTaskActivity(Task task, UUID actorId, String action, String details) {
        if (activityLogService != null) {
            activityLogService.recordByActorId(
                    task.getProject().getWorkspace(),
                    actorId,
                    action,
                    "TASK",
                    task.getId(),
                    details
            );
        }
    }

    private void broadcastBoardUpdate(UUID workspaceId, UUID projectId, UUID taskId, String eventType) {
        if (realtimeEventService != null) {
            realtimeEventService.sendToWorkspaceMembers(
                    workspaceId,
                    "board_updated",
                    Map.of("type", eventType, "projectId", projectId, "taskId", taskId)
            );
        }
    }

    private void checkVersionConflict(Task task, Long requestVersion) {
        if (requestVersion != null && !Objects.equals(task.getVersion(), requestVersion)) {
            throw new ConflictException("Task has been updated by another user. Please refresh and try again.");
        }
    }

    private void requireTaskWriteAccess(UUID projectId, UUID workspaceId, UUID currentUserId) {
        if (projectWriteAccessService != null) {
            projectWriteAccessService.requireWriteAccess(projectId, workspaceId, currentUserId);
        } else {
            workspaceAccessService.requireMembership(workspaceId, currentUserId);
        }
    }
}
