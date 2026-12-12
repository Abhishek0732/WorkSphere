package com.worksphere.task.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.worksphere.project.entity.Project;
import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.project.repository.ProjectRepository;
import com.worksphere.task.dto.CreateLabelRequest;
import com.worksphere.task.dto.LabelDto;
import com.worksphere.task.dto.UpdateTaskLabelsRequest;
import com.worksphere.task.entity.Task;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.repository.TaskLabelRepository;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.repository.WorkspaceRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class TaskLabelIntegrationTest {

    @Autowired private TaskCollaborationService collaborationService;
    @Autowired private UserRepository userRepository;
    @Autowired private WorkspaceRepository workspaceRepository;
    @Autowired private WorkspaceMemberRepository workspaceMemberRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private TaskRepository taskRepository;
    @Autowired private TaskLabelRepository taskLabelRepository;

    @Test
    void updateTaskLabels_persistsAndReturnsLabelsWithoutNullPointerException() {
        User user = userRepository.save(User.builder()
                .name("Label Tester")
                .email("label-test@worksphere.io")
                .password("hashed")
                .role(Role.WORKSPACE_ADMIN)
                .build());

        Workspace workspace = workspaceRepository.save(Workspace.builder()
                .name("Label Workspace")
                .owner(user)
                .build());

        workspaceMemberRepository.save(WorkspaceMember.builder()
                .workspace(workspace)
                .user(user)
                .role(Role.WORKSPACE_ADMIN)
                .build());

        Project project = projectRepository.save(Project.builder()
                .workspace(workspace)
                .name("Label Project")
                .projectKey("LBL")
                .status(ProjectStatus.IN_PROGRESS)
                .build());

        Task task = taskRepository.save(Task.builder()
                .project(project)
                .createdBy(user)
                .title("Test Label Attachment")
                .priority(TaskPriority.MEDIUM)
                .build());

        LabelDto bugLabel = collaborationService.createProjectLabel(
                project.getId(), new CreateLabelRequest("Bug", "#ef4444"), user.getId());
        LabelDto uxLabel = collaborationService.createProjectLabel(
                project.getId(), new CreateLabelRequest("UX", "#6366f1"), user.getId());

        List<LabelDto> assigned = collaborationService.updateTaskLabels(
                task.getId(), new UpdateTaskLabelsRequest(List.of(uxLabel.id(), bugLabel.id())), user.getId());

        assertThat(assigned).extracting(LabelDto::name).containsExactly("Bug", "UX");
        assertThat(taskLabelRepository.findAllByTaskIdWithLabel(task.getId())).hasSize(2);

        List<LabelDto> replaced = collaborationService.updateTaskLabels(
                task.getId(), new UpdateTaskLabelsRequest(List.of(uxLabel.id())), user.getId());

        assertThat(replaced).extracting(LabelDto::name).containsExactly("UX");
        assertThat(taskLabelRepository.findAllByTaskIdWithLabel(task.getId())).hasSize(1);
    }
}
