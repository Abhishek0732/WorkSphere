package com.worksphere.task.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.notification.service.NotificationService;
import com.worksphere.project.entity.Project;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.project.service.ProjectService;
import com.worksphere.stage.entity.ProjectStage;
import com.worksphere.stage.repository.ProjectStageRepository;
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
import com.worksphere.user.enums.UserStatus;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class TaskServiceTest {

    @Mock
    private TaskRepository taskRepository;
    @Mock
    private ProjectService projectService;
    @Mock
    private ProjectStageRepository projectStageRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ProjectMemberRepository projectMemberRepository;
    @Mock
    private WorkspaceMemberRepository workspaceMemberRepository;
    @Mock
    private WorkspaceAccessService workspaceAccessService;
    @Mock
    private NotificationService notificationService;

    private TaskService taskService;

    private User creator;
    private Workspace workspace;
    private Project project;
    private ProjectStage backlogStage;
    private ProjectStage testingStage;
    private UUID creatorId;
    private UUID workspaceId;
    private UUID projectId;
    private UUID taskId;

    @BeforeEach
    void setUp() {
        taskService = new TaskService(
                taskRepository,
                projectService,
                projectStageRepository,
                userRepository,
                projectMemberRepository,
                workspaceMemberRepository,
                workspaceAccessService,
                notificationService,
                new TaskMapper()
        );

        creatorId = UUID.randomUUID();
        workspaceId = UUID.randomUUID();
        projectId = UUID.randomUUID();
        taskId = UUID.randomUUID();

        creator = User.builder()
                .id(creatorId)
                .name("Alice")
                .email("alice@worksphere.io")
                .role(Role.WORKSPACE_ADMIN)
                .status(UserStatus.ACTIVE)
                .build();

        workspace = Workspace.builder()
                .id(workspaceId)
                .name("Engineering")
                .owner(creator)
                .build();

        project = Project.builder()
                .id(projectId)
                .name("Sprint 1")
                .workspace(workspace)
                .build();

        backlogStage = ProjectStage.builder()
                .id(UUID.randomUUID())
                .project(project)
                .name("Backlog")
                .position(0)
                .done(false)
                .build();

        testingStage = ProjectStage.builder()
                .id(UUID.randomUUID())
                .project(project)
                .name("QA Testing")
                .position(1)
                .done(false)
                .build();
    }

    @Test
    void createTask_persistsTaskInUserSelectedStage() {
        CreateTaskRequest request = new CreateTaskRequest(
                "Implement Login", "Add JWT auth", TaskPriority.HIGH, null, null, backlogStage.getId());

        when(projectService.requireActiveProject(projectId)).thenReturn(project);
        when(userRepository.findById(creatorId)).thenReturn(Optional.of(creator));
        when(projectStageRepository.findByIdAndProjectId(backlogStage.getId(), projectId))
                .thenReturn(Optional.of(backlogStage));
        when(taskRepository.saveAndFlush(any(Task.class))).thenAnswer(inv -> {
            Task t = inv.getArgument(0);
            t.setId(taskId);
            t.setCreatedAt(Instant.now());
            return t;
        });

        TaskResponse response = taskService.createTask(projectId, request, creatorId);

        assertThat(response.id()).isEqualTo(taskId);
        assertThat(response.title()).isEqualTo("Implement Login");
        assertThat(response.stageId()).isEqualTo(backlogStage.getId());
        assertThat(response.status()).isEqualTo("Backlog");
        assertThat(response.priority()).isEqualTo(TaskPriority.HIGH);

        ArgumentCaptor<Task> captor = ArgumentCaptor.forClass(Task.class);
        verify(taskRepository).saveAndFlush(captor.capture());
        assertThat(captor.getValue().getStage()).isEqualTo(backlogStage);
        assertThat(captor.getValue().getStatus()).isEqualTo("Backlog");
        assertThat(captor.getValue().getVersion()).isEqualTo(0L);
    }

    @Test
    void createTask_rejectsWhenProjectHasNoStages() {
        CreateTaskRequest request = new CreateTaskRequest(
                "No Stage Task", "Desc", TaskPriority.MEDIUM, null, null, null);

        when(projectService.requireActiveProject(projectId)).thenReturn(project);
        when(userRepository.findById(creatorId)).thenReturn(Optional.of(creator));
        when(projectStageRepository.findAllByProjectIdOrderByPositionAscCreatedAtAsc(projectId))
                .thenReturn(List.of());

        assertThatThrownBy(() -> taskService.createTask(projectId, request, creatorId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("add at least one stage");
    }

    @Test
    void createTask_rejectsAssigneeOutsideWorkspace() {
        UUID externalUserId = UUID.randomUUID();
        CreateTaskRequest request = new CreateTaskRequest(
                "Fix Bug", "Desc", TaskPriority.MEDIUM, null, externalUserId, backlogStage.getId());

        when(projectService.requireActiveProject(projectId)).thenReturn(project);
        when(userRepository.findById(creatorId)).thenReturn(Optional.of(creator));
        when(projectStageRepository.findByIdAndProjectId(backlogStage.getId(), projectId))
                .thenReturn(Optional.of(backlogStage));
        when(workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, externalUserId)).thenReturn(false);

        assertThatThrownBy(() -> taskService.createTask(projectId, request, creatorId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("must be a member of the workspace");
    }

    @Test
    void updateTask_throwsConflictOnOutdatedVersion() {
        Task task = Task.builder()
                .id(taskId)
                .project(project)
                .stage(backlogStage)
                .createdBy(creator)
                .title("Original Title")
                .status("Backlog")
                .priority(TaskPriority.LOW)
                .version(3L)
                .build();

        when(taskRepository.findByIdWithDetails(taskId)).thenReturn(Optional.of(task));

        UpdateTaskRequest request = new UpdateTaskRequest(
                "Concurrent Edit", "Desc", "QA Testing", testingStage.getId(), TaskPriority.HIGH, null, 2L);

        assertThatThrownBy(() -> taskService.updateTask(taskId, request, creatorId))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("updated by another user");
    }

    @Test
    void updateStatus_movesTaskBetweenCustomStagesSuccessfully() {
        Task task = Task.builder()
                .id(taskId)
                .project(project)
                .stage(backlogStage)
                .createdBy(creator)
                .title("Move on Board")
                .status("Backlog")
                .priority(TaskPriority.MEDIUM)
                .version(1L)
                .build();

        when(taskRepository.findByIdWithDetails(taskId)).thenReturn(Optional.of(task));
        when(projectStageRepository.findByIdAndProjectId(testingStage.getId(), projectId))
                .thenReturn(Optional.of(testingStage));
        when(taskRepository.saveAndFlush(any(Task.class))).thenAnswer(inv -> inv.getArgument(0));

        TaskResponse response = taskService.updateStatus(
                taskId, new UpdateTaskStatusRequest(testingStage.getId(), null, 1L), creatorId);

        assertThat(response.stageId()).isEqualTo(testingStage.getId());
        assertThat(response.status()).isEqualTo("QA Testing");
    }

    @Test
    void deleteTask_rejectsUnauthorizedUser() {
        User otherUser = User.builder().id(UUID.randomUUID()).build();
        Task task = Task.builder()
                .id(taskId)
                .project(project)
                .createdBy(creator)
                .build();

        when(taskRepository.findByIdWithDetails(taskId)).thenReturn(Optional.of(task));
        when(workspaceAccessService.requireMembership(workspaceId, otherUser.getId()))
                .thenReturn(WorkspaceMember.builder().workspace(workspace).user(otherUser).role(Role.TEAM_MEMBER).build());
        when(projectMemberRepository.findByProjectIdAndUserId(projectId, otherUser.getId())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> taskService.deleteTask(taskId, otherUser.getId()))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("Only the task creator");
    }

    @Test
    void updateTask_consecutiveUpdates_preservesOptimisticLockChain() {
        Task task = Task.builder()
                .id(taskId)
                .project(project)
                .stage(backlogStage)
                .createdBy(creator)
                .title("Initial Title")
                .description("Initial Desc")
                .status("Backlog")
                .priority(TaskPriority.LOW)
                .version(0L)
                .build();

        when(taskRepository.findByIdWithDetails(taskId)).thenReturn(Optional.of(task));
        when(projectStageRepository.findByIdAndProjectId(backlogStage.getId(), projectId))
                .thenReturn(Optional.of(backlogStage));
        when(taskRepository.saveAndFlush(any(Task.class))).thenAnswer(inv -> {
            Task t = inv.getArgument(0);
            t.setVersion(t.getVersion() + 1);
            return t;
        });

        UpdateTaskRequest titleEdit = new UpdateTaskRequest(
                "Updated Title", "Initial Desc", "Backlog", backlogStage.getId(), TaskPriority.LOW, null, 0L);
        TaskResponse res1 = taskService.updateTask(taskId, titleEdit, creatorId);

        assertThat(res1.title()).isEqualTo("Updated Title");
        assertThat(res1.version()).isEqualTo(1L);

        UpdateTaskRequest descEdit = new UpdateTaskRequest(
                "Updated Title", "Updated Description", "Backlog", backlogStage.getId(), TaskPriority.LOW, null, 1L);
        TaskResponse res2 = taskService.updateTask(taskId, descEdit, creatorId);

        assertThat(res2.description()).isEqualTo("Updated Description");
        assertThat(res2.version()).isEqualTo(2L);
    }

    @Test
    void updateStatus_notifiesAssigneeWhenMovedByTeammateAndSkipsSelfMove() {
        User assignee = User.builder()
                .id(UUID.randomUUID())
                .name("Bob")
                .email("bob@worksphere.io")
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .build();

        Task task = Task.builder()
                .id(taskId)
                .project(project)
                .stage(backlogStage)
                .createdBy(creator)
                .assignee(assignee)
                .title("Deploy API")
                .status("Backlog")
                .priority(TaskPriority.MEDIUM)
                .version(1L)
                .build();

        when(taskRepository.findByIdWithDetails(taskId)).thenReturn(Optional.of(task));
        when(projectStageRepository.findByIdAndProjectId(testingStage.getId(), projectId))
                .thenReturn(Optional.of(testingStage));
        when(projectStageRepository.findByIdAndProjectId(backlogStage.getId(), projectId))
                .thenReturn(Optional.of(backlogStage));
        when(userRepository.findById(creatorId)).thenReturn(Optional.of(creator));
        when(taskRepository.saveAndFlush(any(Task.class))).thenAnswer(inv -> inv.getArgument(0));

        taskService.updateStatus(taskId, new UpdateTaskStatusRequest(testingStage.getId(), null, 1L), creatorId);

        verify(notificationService, times(1)).sendNotification(
                eq(assignee),
                eq("Alice moved \"Deploy API\" to QA Testing"),
                eq("Stage: Backlog \u2192 QA Testing \u2022 Project: Sprint 1"),
                eq("TASK_STATUS_CHANGED"),
                eq(taskId)
        );

        // Moving own assigned task back should not notify assignee
        taskService.updateStatus(taskId, new UpdateTaskStatusRequest(backlogStage.getId(), null, 1L), assignee.getId());
        verify(notificationService, times(1)).sendNotification(eq(assignee), any(), any(), any(), any());
    }

    @Test
    void updateTask_notifiesAssigneeOnMeaningfulChangesAndSkipsNoOpUpdate() {
        User assignee = User.builder()
                .id(UUID.randomUUID())
                .name("Bob")
                .email("bob@worksphere.io")
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .build();

        Instant dueDate = Instant.parse("2026-12-15T00:00:00Z");
        Task task = Task.builder()
                .id(taskId)
                .project(project)
                .stage(backlogStage)
                .createdBy(creator)
                .assignee(assignee)
                .title("Prepare Release")
                .description("Checklist")
                .status("Backlog")
                .priority(TaskPriority.LOW)
                .version(0L)
                .build();

        when(taskRepository.findByIdWithDetails(taskId)).thenReturn(Optional.of(task));
        when(projectStageRepository.findByIdAndProjectId(backlogStage.getId(), projectId))
                .thenReturn(Optional.of(backlogStage));
        when(userRepository.findById(creatorId)).thenReturn(Optional.of(creator));
        when(taskRepository.saveAndFlush(any(Task.class))).thenAnswer(inv -> {
            Task t = inv.getArgument(0);
            t.setVersion(t.getVersion() + 1);
            return t;
        });

        // No-op save: nothing changed -> no notification
        taskService.updateTask(
                taskId,
                new UpdateTaskRequest("Prepare Release", "Checklist", "Backlog", backlogStage.getId(), TaskPriority.LOW, null, 0L),
                creatorId
        );
        verify(notificationService, never()).sendNotification(eq(assignee), any(), any(), any(), any());

        // Meaningful update: priority + due date changed -> notification sent
        taskService.updateTask(
                taskId,
                new UpdateTaskRequest("Prepare Release", "Checklist", "Backlog", backlogStage.getId(), TaskPriority.HIGH, dueDate, 1L),
                creatorId
        );

        verify(notificationService, times(1)).sendNotification(
                eq(assignee),
                eq("Alice updated \"Prepare Release\""),
                eq("Priority: LOW \u2192 HIGH \u2022 Due date: 2026-12-15 \u2022 Project: Sprint 1"),
                eq("TASK_UPDATED"),
                eq(taskId)
        );
    }
}
