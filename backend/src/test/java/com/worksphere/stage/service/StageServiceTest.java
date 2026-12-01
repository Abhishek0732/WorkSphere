package com.worksphere.stage.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.project.entity.Project;
import com.worksphere.project.service.ProjectService;
import com.worksphere.stage.dto.CreateStageRequest;
import com.worksphere.stage.dto.StageResponse;
import com.worksphere.stage.dto.UpdateStageRequest;
import com.worksphere.stage.entity.ProjectStage;
import com.worksphere.stage.mapper.StageMapper;
import com.worksphere.stage.repository.ProjectStageRepository;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class StageServiceTest {

    @Mock
    private ProjectStageRepository stageRepository;
    @Mock
    private ProjectService projectService;
    @Mock
    private WorkspaceAccessService workspaceAccessService;
    @Mock
    private TaskRepository taskRepository;

    private StageService stageService;
    private UUID projectId;
    private UUID workspaceId;
    private UUID userId;
    private Project project;

    @BeforeEach
    void setUp() {
        stageService = new StageService(
                stageRepository,
                projectService,
                workspaceAccessService,
                taskRepository,
                new StageMapper()
        );
        projectId = UUID.randomUUID();
        workspaceId = UUID.randomUUID();
        userId = UUID.randomUUID();
        Workspace workspace = Workspace.builder().id(workspaceId).name("Acme").build();
        project = Project.builder().id(projectId).name("Web App").workspace(workspace).build();
    }

    @Test
    void listProjectStages_returnsEmptyWhenUserAddedNoStages() {
        when(projectService.requireActiveProject(projectId)).thenReturn(project);
        when(stageRepository.findAllByProjectIdOrderByPositionAscCreatedAtAsc(projectId)).thenReturn(List.of());

        List<StageResponse> stages = stageService.listProjectStages(projectId, userId);

        assertThat(stages).isEmpty();
    }

    @Test
    void createStage_assignsNextPositionAndReturnsCreatedStage() {
        when(projectService.requireActiveProject(projectId)).thenReturn(project);
        when(stageRepository.existsByProjectIdAndNameIgnoreCase(projectId, "Design")).thenReturn(false);
        when(stageRepository.findMaxPositionByProjectId(projectId)).thenReturn(1);
        when(stageRepository.saveAndFlush(any(ProjectStage.class))).thenAnswer(inv -> {
            ProjectStage s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            s.setCreatedAt(Instant.now());
            return s;
        });

        StageResponse response = stageService.createStage(projectId, new CreateStageRequest("Design", false), userId);

        assertThat(response.name()).isEqualTo("Design");
        assertThat(response.position()).isEqualTo(2);
        assertThat(response.done()).isFalse();
    }

    @Test
    void createStage_rejectsDuplicateName() {
        when(projectService.requireActiveProject(projectId)).thenReturn(project);
        when(stageRepository.existsByProjectIdAndNameIgnoreCase(projectId, "QA")).thenReturn(true);

        assertThatThrownBy(() -> stageService.createStage(projectId, new CreateStageRequest("QA", false), userId))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("already exists");
    }

    @Test
    void updateStage_renamesStageAndSyncsTaskStatuses() {
        UUID stageId = UUID.randomUUID();
        ProjectStage existing = ProjectStage.builder()
                .id(stageId)
                .project(project)
                .name("Old Name")
                .position(0)
                .done(false)
                .build();

        when(stageRepository.findByIdWithProject(stageId)).thenReturn(Optional.of(existing));
        when(stageRepository.existsByProjectIdAndNameIgnoreCaseAndIdNot(projectId, "New Name", stageId))
                .thenReturn(false);
        when(stageRepository.saveAndFlush(any(ProjectStage.class))).thenAnswer(inv -> inv.getArgument(0));

        StageResponse response = stageService.updateStage(stageId, new UpdateStageRequest("New Name", true), userId);

        assertThat(response.name()).isEqualTo("New Name");
        assertThat(response.done()).isTrue();
        verify(taskRepository).updateStatusForStage(stageId, "New Name");
    }

    @Test
    void deleteStage_rejectsWhenTasksStillExistInStage() {
        UUID stageId = UUID.randomUUID();
        ProjectStage existing = ProjectStage.builder()
                .id(stageId)
                .project(project)
                .name("Review")
                .build();

        when(stageRepository.findByIdWithProject(stageId)).thenReturn(Optional.of(existing));
        when(taskRepository.existsByStageId(stageId)).thenReturn(true);

        assertThatThrownBy(() -> stageService.deleteStage(stageId, userId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Move or delete all tasks");
    }
}
