package com.worksphere.task.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.project.entity.Project;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.project.service.ProjectService;
import com.worksphere.realtime.service.RealtimeEventService;
import com.worksphere.task.dto.AttachmentDto;
import com.worksphere.task.dto.CreateLabelRequest;
import com.worksphere.task.dto.CreateSubtaskRequest;
import com.worksphere.task.dto.LabelDto;
import com.worksphere.task.dto.SubtaskDto;
import com.worksphere.task.dto.UploadAttachmentRequest;
import com.worksphere.task.entity.ProjectLabel;
import com.worksphere.task.entity.Task;
import com.worksphere.task.entity.TaskAttachment;
import com.worksphere.task.entity.TaskSubtask;
import com.worksphere.task.repository.ProjectLabelRepository;
import com.worksphere.task.repository.TaskAttachmentRepository;
import com.worksphere.task.repository.TaskLabelRepository;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.task.repository.TaskSubtaskRepository;
import com.worksphere.task.repository.TaskWatcherRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class TaskCollaborationServiceTest {

    @Mock private TaskRepository taskRepository;
    @Mock private TaskSubtaskRepository subtaskRepository;
    @Mock private ProjectLabelRepository projectLabelRepository;
    @Mock private TaskLabelRepository taskLabelRepository;
    @Mock private TaskAttachmentRepository attachmentRepository;
    @Mock private TaskWatcherRepository watcherRepository;
    @Mock private ProjectMemberRepository projectMemberRepository;
    @Mock private UserRepository userRepository;
    @Mock private ProjectService projectService;
    @Mock private TaskService taskService;
    @Mock private WorkspaceAccessService workspaceAccessService;
    @Mock private ActivityLogService activityLogService;
    @Mock private RealtimeEventService realtimeEventService;

    private TaskCollaborationService service;
    private UUID userId;
    private UUID projectId;
    private UUID workspaceId;
    private UUID taskId;
    private Workspace workspace;
    private Project project;
    private Task task;
    private User user;

    @BeforeEach
    void setUp() {
        service = new TaskCollaborationService(
                taskRepository,
                subtaskRepository,
                projectLabelRepository,
                taskLabelRepository,
                attachmentRepository,
                watcherRepository,
                projectMemberRepository,
                userRepository,
                projectService,
                taskService,
                workspaceAccessService,
                activityLogService,
                realtimeEventService
        );
        userId = UUID.randomUUID();
        workspaceId = UUID.randomUUID();
        projectId = UUID.randomUUID();
        taskId = UUID.randomUUID();

        user = User.builder().id(userId).name("Abhishek").build();
        workspace = Workspace.builder().id(workspaceId).name("Core").owner(user).build();
        project = Project.builder().id(projectId).name("WebApp").workspace(workspace).build();
        task = Task.builder().id(taskId).title("Implement OAuth").project(project).build();
    }

    @Test
    void createSubtask_assignsIncrementedPositionAndRecordsActivity() {
        when(taskRepository.findByIdWithDetails(taskId)).thenReturn(Optional.of(task));
        when(subtaskRepository.findMaxPositionByTaskId(taskId)).thenReturn(2);
        when(subtaskRepository.save(any(TaskSubtask.class))).thenAnswer(inv -> {
            TaskSubtask st = inv.getArgument(0);
            st.setId(UUID.randomUUID());
            return st;
        });

        SubtaskDto created = service.createSubtask(taskId, new CreateSubtaskRequest("  Add PKCE test  "), userId);

        assertThat(created.title()).isEqualTo("Add PKCE test");
        assertThat(created.position()).isEqualTo(3);
        assertThat(created.completed()).isFalse();
        verify(realtimeEventService).sendToWorkspaceMembers(eq(workspaceId), eq("board_updated"), any());
    }

    @Test
    void createProjectLabel_createsLabel() {
        when(projectService.requireActiveProject(projectId)).thenReturn(project);
        when(projectLabelRepository.existsByProjectIdAndNameIgnoreCase(projectId, "Security")).thenReturn(false);
        when(projectLabelRepository.save(any(ProjectLabel.class))).thenAnswer(inv -> {
            ProjectLabel lbl = inv.getArgument(0);
            lbl.setId(UUID.randomUUID());
            return lbl;
        });

        LabelDto label = service.createProjectLabel(projectId, new CreateLabelRequest("Security", "#ef4444"), userId);

        assertThat(label.name()).isEqualTo("Security");
        assertThat(label.color()).isEqualTo("#ef4444");
    }

    @Test
    void uploadAttachment_validatesBase64AndStoresMetadata() {
        when(taskRepository.findByIdWithDetails(taskId)).thenReturn(Optional.of(task));
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(attachmentRepository.save(any(TaskAttachment.class))).thenAnswer(inv -> {
            TaskAttachment a = inv.getArgument(0);
            a.setId(UUID.randomUUID());
            return a;
        });

        String b64 = Base64.getEncoder().encodeToString("hello spec".getBytes(StandardCharsets.UTF_8));
        AttachmentDto dto = service.uploadAttachment(
                taskId,
                new UploadAttachmentRequest("spec.txt", "text/plain", 10, b64),
                userId
        );

        assertThat(dto.fileName()).isEqualTo("spec.txt");
        assertThat(dto.fileSize()).isEqualTo(10);

        assertThatThrownBy(() -> service.uploadAttachment(
                taskId,
                new UploadAttachmentRequest("bad.bin", "application/octet-stream", 10, "not-valid-base64!!!"),
                userId
        )).isInstanceOf(BadRequestException.class);
    }
}
