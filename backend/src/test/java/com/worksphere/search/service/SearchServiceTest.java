package com.worksphere.search.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.worksphere.project.entity.Project;
import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.project.repository.ProjectRepository;
import com.worksphere.search.dto.GlobalSearchResponse;
import com.worksphere.task.entity.Task;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.user.entity.User;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.repository.WorkspaceRepository;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

@ExtendWith(MockitoExtension.class)
class SearchServiceTest {

    @Mock
    private WorkspaceRepository workspaceRepository;
    @Mock
    private ProjectRepository projectRepository;
    @Mock
    private TaskRepository taskRepository;

    private SearchService searchService;
    private UUID userId;

    @BeforeEach
    void setUp() {
        searchService = new SearchService(workspaceRepository, projectRepository, taskRepository);
        userId = UUID.randomUUID();
    }

    @Test
    void search_blankQueryReturnsEmptyHits() {
        GlobalSearchResponse res = searchService.search("   ", userId);
        assertThat(res.workspaces()).isEmpty();
        assertThat(res.projects()).isEmpty();
        assertThat(res.tasks()).isEmpty();
    }

    @Test
    void search_returnsScopedWorkspaceProjectAndTaskHits() {
        User owner = User.builder().id(userId).name("Abhishek").build();
        UUID wsId = UUID.randomUUID();
        Workspace ws = Workspace.builder().id(wsId).name("Acme Alpha").owner(owner).build();

        UUID projId = UUID.randomUUID();
        Project proj = Project.builder()
                .id(projId)
                .name("Alpha Portal")
                .workspace(ws)
                .status(ProjectStatus.IN_PROGRESS)
                .build();

        UUID taskId = UUID.randomUUID();
        Task task = Task.builder()
                .id(taskId)
                .taskKey("ALP-7")
                .title("Fix Alpha login")
                .status("In Progress")
                .priority(TaskPriority.HIGH)
                .project(proj)
                .build();

        when(workspaceRepository.findAllActiveForUser(eq(userId), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(ws)));
        when(projectRepository.findAllActiveByWorkspaceId(eq(wsId), eq(null), eq("alpha"), eq(null), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(proj)));
        when(taskRepository.findAllAccessibleByUserWithFilters(
                eq(userId), eq(null), eq(null), eq(null), eq(null), eq(null), eq(null), eq("alpha"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(task)));

        GlobalSearchResponse res = searchService.search("alpha", userId);

        assertThat(res.workspaces()).hasSize(1);
        assertThat(res.workspaces().get(0).url()).isEqualTo("/workspaces/" + wsId);
        assertThat(res.projects()).hasSize(1);
        assertThat(res.projects().get(0).url()).isEqualTo("/projects/" + projId);
        assertThat(res.tasks()).hasSize(1);
        assertThat(res.tasks().get(0).title()).isEqualTo("[ALP-7] Fix Alpha login");
        assertThat(res.tasks().get(0).url()).isEqualTo("/projects/" + projId + "/tasks/" + taskId);
    }
}
