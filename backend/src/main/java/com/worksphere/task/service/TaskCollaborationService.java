package com.worksphere.task.service;

import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.project.entity.Project;
import com.worksphere.project.enums.ProjectMemberRole;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.project.service.ProjectService;
import com.worksphere.project.service.ProjectWriteAccessService;
import com.worksphere.realtime.service.RealtimeEventService;
import com.worksphere.task.dto.AttachmentDto;
import com.worksphere.task.dto.CreateLabelRequest;
import com.worksphere.task.dto.CreateSubtaskRequest;
import com.worksphere.task.dto.LabelDto;
import com.worksphere.task.dto.SubtaskDto;
import com.worksphere.task.dto.TaskDependenciesResponse;
import com.worksphere.task.dto.TaskDependencyDto;
import com.worksphere.task.dto.TaskResponse;
import com.worksphere.task.dto.UpdateSubtaskRequest;
import com.worksphere.task.dto.UpdateTaskLabelsRequest;
import com.worksphere.task.dto.UploadAttachmentRequest;
import com.worksphere.task.entity.ProjectLabel;
import com.worksphere.task.entity.Task;
import com.worksphere.task.entity.TaskAttachment;
import com.worksphere.task.entity.TaskDependency;
import com.worksphere.task.entity.TaskLabel;
import com.worksphere.task.entity.TaskSubtask;
import com.worksphere.task.entity.TaskWatcher;
import com.worksphere.task.repository.ProjectLabelRepository;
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
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Handles subtasks, labels, file attachments, watchers, and task cloning.
 */
@Service
@RequiredArgsConstructor
public class TaskCollaborationService {

    private static final long MAX_ATTACHMENT_BYTES = 2_000_000L;

    private final TaskRepository taskRepository;
    private final TaskSubtaskRepository subtaskRepository;
    private final ProjectLabelRepository projectLabelRepository;
    private final TaskLabelRepository taskLabelRepository;
    private final TaskAttachmentRepository attachmentRepository;
    private final TaskWatcherRepository watcherRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final UserRepository userRepository;
    private final ProjectService projectService;
    private final TaskService taskService;
    private final WorkspaceAccessService workspaceAccessService;
    private final ActivityLogService activityLogService;
    private final RealtimeEventService realtimeEventService;

    @Autowired(required = false)
    private TaskDependencyRepository dependencyRepository;

    @Autowired(required = false)
    private ProjectWriteAccessService projectWriteAccessService;

    // ---- Subtasks ----

    @Transactional(readOnly = true)
    public List<SubtaskDto> listSubtasks(UUID taskId, UUID currentUserId) {
        Task task = requireAccessibleTask(taskId, currentUserId);
        return subtaskRepository.findAllByTaskIdOrderByPositionAscCreatedAtAsc(task.getId())
                .stream()
                .map(this::toSubtaskDto)
                .toList();
    }

    @Transactional
    public SubtaskDto createSubtask(UUID taskId, CreateSubtaskRequest request, UUID currentUserId) {
        Task task = requireWritableTask(taskId, currentUserId);
        int nextPos = subtaskRepository.findMaxPositionByTaskId(taskId) + 1;
        TaskSubtask saved = subtaskRepository.save(TaskSubtask.builder()
                .task(task)
                .title(request.title().trim())
                .completed(false)
                .position(nextPos)
                .build());
        activityLogService.recordByActorId(task.getProject().getWorkspace(), currentUserId,
                "ADDED_SUBTASK", "TASK", taskId, "Added checklist item: " + saved.getTitle());
        broadcast(task, "SUBTASK_UPDATED");
        return toSubtaskDto(saved);
    }

    @Transactional
    public SubtaskDto updateSubtask(UUID subtaskId, UpdateSubtaskRequest request, UUID currentUserId) {
        TaskSubtask subtask = subtaskRepository.findByIdWithTask(subtaskId)
                .orElseThrow(() -> new ResourceNotFoundException("Subtask not found"));
        Task task = subtask.getTask();
        requireProjectWriteAccess(task.getProject().getId(), task.getProject().getWorkspace().getId(), currentUserId);

        if (request.title() != null && !request.title().isBlank()) {
            subtask.setTitle(request.title().trim());
        }
        if (request.completed() != null) {
            subtask.setCompleted(request.completed());
        }
        TaskSubtask saved = subtaskRepository.save(subtask);
        broadcast(task, "SUBTASK_UPDATED");
        return toSubtaskDto(saved);
    }

    @Transactional
    public void deleteSubtask(UUID subtaskId, UUID currentUserId) {
        TaskSubtask subtask = subtaskRepository.findByIdWithTask(subtaskId)
                .orElseThrow(() -> new ResourceNotFoundException("Subtask not found"));
        Task task = subtask.getTask();
        requireProjectWriteAccess(task.getProject().getId(), task.getProject().getWorkspace().getId(), currentUserId);
        subtaskRepository.delete(subtask);
        broadcast(task, "SUBTASK_UPDATED");
    }

    // ---- Project Labels & Task Labels ----

    @Transactional(readOnly = true)
    public List<LabelDto> listProjectLabels(UUID projectId, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);
        return projectLabelRepository.findAllByProjectIdOrderByNameAsc(projectId)
                .stream()
                .map(this::toLabelDto)
                .toList();
    }

    @Transactional
    public LabelDto createProjectLabel(UUID projectId, CreateLabelRequest request, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        requireProjectWriteAccess(projectId, project.getWorkspace().getId(), currentUserId);

        String trimmed = request.name().trim();
        if (projectLabelRepository.existsByProjectIdAndNameIgnoreCase(projectId, trimmed)) {
            throw new ConflictException("Label \"" + trimmed + "\" already exists in this project");
        }

        ProjectLabel saved = projectLabelRepository.save(ProjectLabel.builder()
                .project(project)
                .name(trimmed)
                .color(request.color() != null && !request.color().isBlank() ? request.color().trim() : "indigo")
                .build());
        return toLabelDto(saved);
    }

    @Transactional
    public void deleteProjectLabel(UUID labelId, UUID currentUserId) {
        ProjectLabel label = projectLabelRepository.findByIdWithProject(labelId)
                .orElseThrow(() -> new ResourceNotFoundException("Label not found"));
        requireProjectWriteAccess(label.getProject().getId(), label.getProject().getWorkspace().getId(), currentUserId);
        projectLabelRepository.delete(label);
    }

    @Transactional
    public List<LabelDto> updateTaskLabels(UUID taskId, UpdateTaskLabelsRequest request, UUID currentUserId) {
        Task task = requireWritableTask(taskId, currentUserId);
        UUID projectId = task.getProject().getId();
        UUID workspaceId = task.getProject().getWorkspace().getId();

        Set<UUID> requestedIds = new HashSet<>(request.labelIds());
        List<ProjectLabel> projectLabels = projectLabelRepository.findAllByProjectIdOrderByNameAsc(projectId);
        Map<UUID, ProjectLabel> allowedById = projectLabels.stream()
                .collect(java.util.stream.Collectors.toMap(ProjectLabel::getId, l -> l));

        for (UUID labelId : requestedIds) {
            if (!allowedById.containsKey(labelId)) {
                throw new BadRequestException("Label does not belong to this project");
            }
        }

        taskLabelRepository.deleteAllByTaskId(taskId);
        List<TaskLabel> newMappings = new ArrayList<>();
        for (UUID labelId : requestedIds) {
            newMappings.add(TaskLabel.builder()
                    .taskId(taskId)
                    .labelId(labelId)
                    .label(allowedById.get(labelId))
                    .build());
        }
        taskLabelRepository.saveAllAndFlush(newMappings);
        broadcast(workspaceId, projectId, taskId, "LABELS_UPDATED");

        return requestedIds.stream()
                .map(allowedById::get)
                .sorted(Comparator.comparing(ProjectLabel::getName, String.CASE_INSENSITIVE_ORDER))
                .map(this::toLabelDto)
                .toList();
    }

    // ---- File Attachments ----

    @Transactional(readOnly = true)
    public List<AttachmentDto> listAttachments(UUID taskId, UUID currentUserId) {
        requireAccessibleTask(taskId, currentUserId);
        return attachmentRepository.findAllByTaskIdWithUploader(taskId)
                .stream()
                .map(this::toAttachmentDto)
                .toList();
    }

    @Transactional
    public AttachmentDto uploadAttachment(UUID taskId, UploadAttachmentRequest request, UUID currentUserId) {
        Task task = requireWritableTask(taskId, currentUserId);
        User uploader = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        String rawBase64 = stripDataUrlPrefix(request.dataBase64().trim());
        byte[] decoded;
        try {
            decoded = Base64.getDecoder().decode(rawBase64);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Invalid Base64 attachment content");
        }
        if (decoded.length == 0 || decoded.length > MAX_ATTACHMENT_BYTES) {
            throw new BadRequestException("Attachment must be between 1 byte and 2 MB");
        }

        TaskAttachment saved = attachmentRepository.save(TaskAttachment.builder()
                .task(task)
                .uploadedBy(uploader)
                .fileName(sanitizeFileName(request.fileName()))
                .contentType(request.contentType().trim())
                .fileSize(decoded.length)
                .dataBase64(rawBase64)
                .build());

        activityLogService.recordByActorId(task.getProject().getWorkspace(), currentUserId,
                "ADDED_ATTACHMENT", "TASK", taskId, "Uploaded file: " + saved.getFileName());
        broadcast(task, "ATTACHMENT_ADDED");
        return toAttachmentDto(saved);
    }

    @Transactional(readOnly = true)
    public TaskAttachment downloadAttachment(UUID attachmentId, UUID currentUserId) {
        TaskAttachment attachment = attachmentRepository.findByIdWithDetails(attachmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Attachment not found"));
        workspaceAccessService.requireMembership(attachment.getTask().getProject().getWorkspace().getId(), currentUserId);
        return attachment;
    }

    @Transactional
    public void deleteAttachment(UUID attachmentId, UUID currentUserId) {
        TaskAttachment attachment = attachmentRepository.findByIdWithDetails(attachmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Attachment not found"));
        Task task = attachment.getTask();
        UUID workspaceId = task.getProject().getWorkspace().getId();
        WorkspaceMember member = requireProjectWriteAccess(task.getProject().getId(), workspaceId, currentUserId);

        boolean isUploader = attachment.getUploadedBy().getId().equals(currentUserId);
        boolean isWsAdmin = member.getRole() == Role.WORKSPACE_ADMIN;
        boolean isProjManager = projectMemberRepository.findByProjectIdAndUserId(task.getProject().getId(), currentUserId)
                .map(pm -> pm.getRole() == ProjectMemberRole.MANAGER)
                .orElse(false);

        if (!isUploader && !isWsAdmin && !isProjManager) {
            throw new ForbiddenException("You do not have permission to delete this attachment");
        }

        attachmentRepository.delete(attachment);
        broadcast(task, "ATTACHMENT_DELETED");
    }

    // ---- Watchers & Clone ----

    @Transactional
    public Map<String, Object> watchTask(UUID taskId, UUID currentUserId) {
        requireAccessibleTask(taskId, currentUserId);
        if (!watcherRepository.existsByTaskIdAndUserId(taskId, currentUserId)) {
            watcherRepository.save(TaskWatcher.builder().taskId(taskId).userId(currentUserId).build());
        }
        return Map.of("watching", true);
    }

    @Transactional
    public Map<String, Object> unwatchTask(UUID taskId, UUID currentUserId) {
        requireAccessibleTask(taskId, currentUserId);
        watcherRepository.deleteByTaskIdAndUserId(taskId, currentUserId);
        return Map.of("watching", false);
    }

    @Transactional
    public TaskResponse cloneTask(UUID taskId, UUID currentUserId) {
        Task source = requireWritableTask(taskId, currentUserId);
        User creator = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Project project = source.getProject();
        String copyTitle = source.getTitle().startsWith("Copy of ")
                ? source.getTitle()
                : "Copy of " + source.getTitle();
        if (copyTitle.length() > 200) {
            copyTitle = copyTitle.substring(0, 200);
        }

        int nextPos = source.getStage() != null
                ? taskRepository.findMaxPositionByStageId(source.getStage().getId()) + 1
                : 0;

        Task cloned = Task.builder()
                .project(project)
                .stage(source.getStage())
                .createdBy(creator)
                .assignee(source.getAssignee())
                .title(copyTitle)
                .taskKey(taskService.allocateTaskKey(project))
                .description(source.getDescription())
                .status(source.getStage() != null ? source.getStage().getName() : source.getStatus())
                .priority(source.getPriority())
                .dueDate(source.getDueDate())
                .dueReminderSent(false)
                .position(nextPos)
                .deleted(false)
                .version(0L)
                .build();

        Task saved = taskRepository.saveAndFlush(cloned);

        List<TaskSubtask> sourceSubtasks = subtaskRepository.findAllByTaskIdOrderByPositionAscCreatedAtAsc(source.getId());
        for (TaskSubtask st : sourceSubtasks) {
            subtaskRepository.save(TaskSubtask.builder()
                    .task(saved)
                    .title(st.getTitle())
                    .completed(false)
                    .position(st.getPosition())
                    .build());
        }

        List<TaskLabel> sourceLabels = taskLabelRepository.findAllByTaskIdWithLabel(source.getId());
        for (TaskLabel tl : sourceLabels) {
            taskLabelRepository.save(TaskLabel.builder()
                    .taskId(saved.getId())
                    .labelId(tl.getLabelId())
                    .build());
        }

        activityLogService.recordByActorId(project.getWorkspace(), currentUserId,
                "CLONED_TASK", "TASK", saved.getId(), "Duplicated from " + source.getTitle());
        broadcast(saved, "TASK_CREATED");
        return taskService.enrichSingle(saved, currentUserId);
    }

    // ---- Task Dependencies ----

    @Transactional(readOnly = true)
    public TaskDependenciesResponse listDependencies(UUID taskId, UUID currentUserId) {
        requireAccessibleTask(taskId, currentUserId);
        if (dependencyRepository == null) {
            return new TaskDependenciesResponse(List.of(), List.of());
        }
        List<TaskDependencyDto> blockedBy = dependencyRepository.findBlockedByWithTarget(taskId)
                .stream()
                .map(d -> toDependencyDto(d.getDependsOnTask()))
                .toList();
        List<TaskDependencyDto> blocking = dependencyRepository.findBlockingWithSource(taskId)
                .stream()
                .map(d -> toDependencyDto(d.getTask()))
                .toList();
        return new TaskDependenciesResponse(blockedBy, blocking);
    }

    @Transactional
    public TaskDependenciesResponse addDependency(UUID taskId, UUID dependsOnTaskId, UUID currentUserId) {
        Task task = requireWritableTask(taskId, currentUserId);
        if (taskId.equals(dependsOnTaskId)) {
            throw new BadRequestException("A task cannot depend on itself");
        }
        Task blocker = requireAccessibleTask(dependsOnTaskId, currentUserId);
        if (!task.getProject().getId().equals(blocker.getProject().getId())) {
            throw new BadRequestException("Task dependencies must belong to the same project");
        }
        if (dependencyRepository.existsByTaskIdAndDependsOnTaskId(taskId, dependsOnTaskId)) {
            return listDependencies(taskId, currentUserId);
        }
        if (createsCircularDependency(taskId, dependsOnTaskId)) {
            throw new BadRequestException("Adding this dependency would create a circular dependency");
        }

        dependencyRepository.saveAndFlush(TaskDependency.builder()
                .task(task)
                .dependsOnTask(blocker)
                .build());

        String blockerLabel = blocker.getTaskKey() != null ? blocker.getTaskKey() : blocker.getTitle();
        activityLogService.recordByActorId(task.getProject().getWorkspace(), currentUserId,
                "ADDED_DEPENDENCY", "TASK", taskId, "Marked blocked by " + blockerLabel);
        broadcast(task, "DEPENDENCY_UPDATED");
        return listDependencies(taskId, currentUserId);
    }

    @Transactional
    public TaskDependenciesResponse removeDependency(UUID taskId, UUID dependsOnTaskId, UUID currentUserId) {
        Task task = requireWritableTask(taskId, currentUserId);
        if (dependencyRepository != null) {
            dependencyRepository.deleteByTaskIdAndDependsOnTaskId(taskId, dependsOnTaskId);
        }
        broadcast(task, "DEPENDENCY_UPDATED");
        return listDependencies(taskId, currentUserId);
    }

    private boolean createsCircularDependency(UUID taskId, UUID blockerId) {
        Set<UUID> visited = new HashSet<>();
        Deque<UUID> stack = new ArrayDeque<>();
        stack.push(blockerId);
        while (!stack.isEmpty()) {
            UUID current = stack.pop();
            if (current.equals(taskId)) {
                return true;
            }
            if (!visited.add(current)) {
                continue;
            }
            for (UUID next : dependencyRepository.findDependencyTargetIds(current)) {
                stack.push(next);
            }
        }
        return false;
    }

    private TaskDependencyDto toDependencyDto(Task target) {
        boolean done = (target.getStage() != null && target.getStage().isDone())
                || "DONE".equalsIgnoreCase(target.getStatus())
                || "CANCELLED".equalsIgnoreCase(target.getStatus());
        return new TaskDependencyDto(
                target.getId(),
                target.getTaskKey(),
                target.getTitle(),
                target.getStage() != null ? target.getStage().getName() : target.getStatus(),
                done,
                target.getPriority()
        );
    }

    private Task requireAccessibleTask(UUID taskId, UUID currentUserId) {
        Task task = taskRepository.findByIdWithDetails(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        workspaceAccessService.requireMembership(task.getProject().getWorkspace().getId(), currentUserId);
        return task;
    }

    private Task requireWritableTask(UUID taskId, UUID currentUserId) {
        Task task = taskRepository.findByIdWithDetails(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        requireProjectWriteAccess(task.getProject().getId(), task.getProject().getWorkspace().getId(), currentUserId);
        return task;
    }

    private WorkspaceMember requireProjectWriteAccess(UUID projectId, UUID workspaceId, UUID currentUserId) {
        if (projectWriteAccessService != null) {
            return projectWriteAccessService.requireWriteAccess(projectId, workspaceId, currentUserId);
        }
        return workspaceAccessService.requireMembership(workspaceId, currentUserId);
    }

    private void broadcast(Task task, String type) {
        broadcast(task.getProject().getWorkspace().getId(), task.getProject().getId(), task.getId(), type);
    }

    private void broadcast(UUID workspaceId, UUID projectId, UUID taskId, String type) {
        realtimeEventService.sendToWorkspaceMembers(
                workspaceId,
                "board_updated",
                Map.of("type", type, "projectId", projectId, "taskId", taskId)
        );
    }

    private SubtaskDto toSubtaskDto(TaskSubtask s) {
        return new SubtaskDto(s.getId(), s.getTask().getId(), s.getTitle(), s.isCompleted(), s.getPosition(), s.getCreatedAt());
    }

    private LabelDto toLabelDto(ProjectLabel l) {
        return new LabelDto(l.getId(), l.getProject().getId(), l.getName(), l.getColor());
    }

    private AttachmentDto toAttachmentDto(TaskAttachment a) {
        return new AttachmentDto(
                a.getId(),
                a.getTask().getId(),
                a.getUploadedBy().getId(),
                a.getUploadedBy().getName(),
                a.getFileName(),
                a.getContentType(),
                a.getFileSize(),
                a.getCreatedAt()
        );
    }

    private String stripDataUrlPrefix(String raw) {
        int commaIdx = raw.indexOf(',');
        if (raw.startsWith("data:") && commaIdx != -1) {
            return raw.substring(commaIdx + 1);
        }
        return raw;
    }

    private String sanitizeFileName(String raw) {
        String cleaned = raw.replaceAll("[\\\\/:*?\"<>|\\r\\n]", "_").trim();
        return cleaned.isEmpty() ? "attachment" : cleaned;
    }
}
