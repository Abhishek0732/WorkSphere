package com.worksphere.task.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.project.dto.CreateSavedViewRequest;
import com.worksphere.project.dto.SavedBoardViewDto;
import com.worksphere.project.entity.Project;
import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.project.repository.ProjectRepository;
import com.worksphere.project.service.SavedBoardViewService;
import com.worksphere.stage.entity.ProjectStage;
import com.worksphere.stage.repository.ProjectStageRepository;
import com.worksphere.task.dto.CreateTaskRequest;
import com.worksphere.task.dto.ReorderTasksRequest;
import com.worksphere.task.dto.TaskDependenciesResponse;
import com.worksphere.task.dto.TaskResponse;
import com.worksphere.task.dto.UpdateTaskStatusRequest;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.repository.WorkspaceRepository;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class TaskWorkflowEnhancementsIntegrationTest {

    @Autowired private TaskService taskService;
    @Autowired private TaskCollaborationService collaborationService;
    @Autowired private SavedBoardViewService savedBoardViewService;
    @Autowired private UserRepository userRepository;
    @Autowired private WorkspaceRepository workspaceRepository;
    @Autowired private WorkspaceMemberRepository workspaceMemberRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private ProjectStageRepository stageRepository;
    @Autowired private TaskRepository taskRepository;

    private User admin;
    private Workspace workspace;
    private Project project;
    private ProjectStage todoStage;
    private ProjectStage doneStage;

    @BeforeEach
    void setUp() {
        admin = userRepository.save(User.builder()
                .name("Workflow Admin")
                .email("workflow-admin@worksphere.io")
                .password("hashed")
                .role(Role.WORKSPACE_ADMIN)
                .build());

        workspace = workspaceRepository.save(Workspace.builder()
                .name("Workflow Workspace")
                .owner(admin)
                .build());

        workspaceMemberRepository.save(WorkspaceMember.builder()
                .workspace(workspace)
                .user(admin)
                .role(Role.WORKSPACE_ADMIN)
                .build());

        project = projectRepository.save(Project.builder()
                .workspace(workspace)
                .name("Workflow Project")
                .projectKey("WRK")
                .status(ProjectStatus.IN_PROGRESS)
                .build());

        todoStage = stageRepository.save(ProjectStage.builder()
                .project(project)
                .name("To Do")
                .position(0)
                .done(false)
                .build());

        doneStage = stageRepository.save(ProjectStage.builder()
                .project(project)
                .name("Done")
                .position(1)
                .done(true)
                .build());
    }

    @Test
    void orderingAndCrossStageInsertion_persistsPositions() {
        TaskResponse t1 = taskService.createTask(project.getId(),
                new CreateTaskRequest("First", null, TaskPriority.MEDIUM, null, null, todoStage.getId()),
                admin.getId());
        TaskResponse t2 = taskService.createTask(project.getId(),
                new CreateTaskRequest("Second", null, TaskPriority.MEDIUM, null, null, todoStage.getId()),
                admin.getId());
        TaskResponse t3 = taskService.createTask(project.getId(),
                new CreateTaskRequest("Third", null, TaskPriority.MEDIUM, null, null, doneStage.getId()),
                admin.getId());

        assertThat(t1.position()).isEqualTo(0);
        assertThat(t2.position()).isEqualTo(1);

        taskService.reorderTasks(project.getId(), new ReorderTasksRequest(todoStage.getId(), List.of(t2.id(), t1.id())), admin.getId());

        List<TaskResponse> todoOrdered = taskService.listProjectTasks(
                        project.getId(), "To Do", null, admin.getId(),
                        PageRequest.of(0, 20, Sort.by(Sort.Order.asc("position"))))
                .content();
        assertThat(todoOrdered).extracting(TaskResponse::id).containsExactly(t2.id(), t1.id());

        TaskResponse movedFirstToDone = taskService.updateStatus(
                t1.id(), new UpdateTaskStatusRequest(doneStage.getId(), null, null, 0), admin.getId());
        assertThat(movedFirstToDone.stageId()).isEqualTo(doneStage.getId());

        List<TaskResponse> doneOrdered = taskService.listProjectTasks(
                        project.getId(), "Done", null, admin.getId(),
                        PageRequest.of(0, 20, Sort.by(Sort.Order.asc("position"))))
                .content();
        assertThat(doneOrdered).extracting(TaskResponse::id).containsExactly(t1.id(), t3.id());
    }

    @Test
    void softDeleteRestoreAndPermanentDelete_behavesSafely() {
        TaskResponse created = taskService.createTask(project.getId(),
                new CreateTaskRequest("Recoverable", null, TaskPriority.HIGH, null, null, todoStage.getId()),
                admin.getId());

        taskService.deleteTask(created.id(), admin.getId());

        assertThat(taskRepository.countByProjectId(project.getId())).isZero();
        assertThat(taskService.listDeletedTasks(project.getId(), admin.getId()))
                .extracting(TaskResponse::id)
                .containsExactly(created.id());

        TaskResponse restored = taskService.restoreTask(created.id(), admin.getId());
        assertThat(restored.deleted()).isFalse();
        assertThat(taskRepository.countByProjectId(project.getId())).isEqualTo(1);

        taskService.deleteTask(created.id(), admin.getId());
        taskService.permanentlyDeleteTask(created.id(), admin.getId());
        assertThat(taskService.listDeletedTasks(project.getId(), admin.getId())).isEmpty();
    }

    @Test
    void dependencies_rejectsCircularLinksAndTracksOpenBlockerCounts() {
        TaskResponse a = taskService.createTask(project.getId(),
                new CreateTaskRequest("Task A", null, TaskPriority.HIGH, null, null, todoStage.getId()),
                admin.getId());
        TaskResponse b = taskService.createTask(project.getId(),
                new CreateTaskRequest("Task B", null, TaskPriority.MEDIUM, null, null, todoStage.getId()),
                admin.getId());
        TaskResponse c = taskService.createTask(project.getId(),
                new CreateTaskRequest("Task C", null, TaskPriority.LOW, null, null, todoStage.getId()),
                admin.getId());

        TaskDependenciesResponse ab = collaborationService.addDependency(a.id(), b.id(), admin.getId());
        assertThat(ab.blockedBy()).hasSize(1);
        assertThat(taskService.getTask(a.id(), admin.getId()).blockedByCount()).isEqualTo(1);
        assertThat(taskService.getTask(b.id(), admin.getId()).blockingCount()).isEqualTo(1);

        collaborationService.addDependency(b.id(), c.id(), admin.getId());

        assertThatThrownBy(() -> collaborationService.addDependency(c.id(), a.id(), admin.getId()))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("circular");

        TaskDependenciesResponse afterRemove = collaborationService.removeDependency(a.id(), b.id(), admin.getId());
        assertThat(afterRemove.blockedBy()).isEmpty();
    }

    @Test
    void savedBoardViews_createListDuplicateCheckAndDelete() {
        SavedBoardViewDto view = savedBoardViewService.createView(
                project.getId(),
                new CreateSavedViewRequest("My Urgent Overdue", "{\"priority\":\"URGENT\",\"overdue\":true}"),
                admin.getId());

        assertThat(savedBoardViewService.listViews(project.getId(), admin.getId()))
                .extracting(SavedBoardViewDto::id)
                .containsExactly(view.id());

        assertThatThrownBy(() -> savedBoardViewService.createView(
                project.getId(),
                new CreateSavedViewRequest("my urgent overdue", "{\"priority\":\"HIGH\"}"),
                admin.getId()))
                .isInstanceOf(ConflictException.class);

        savedBoardViewService.deleteView(view.id(), admin.getId());
        assertThat(savedBoardViewService.listViews(project.getId(), admin.getId())).isEmpty();
    }
}
