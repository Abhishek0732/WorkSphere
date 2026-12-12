package com.worksphere.stage.service;

import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.common.exception.BadRequestException;
import org.springframework.beans.factory.annotation.Autowired;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.project.entity.Project;
import com.worksphere.project.service.ProjectService;
import com.worksphere.project.service.ProjectWriteAccessService;
import com.worksphere.stage.dto.CreateStageRequest;
import com.worksphere.stage.dto.ReorderStagesRequest;
import com.worksphere.stage.dto.StageResponse;
import com.worksphere.stage.dto.UpdateStageRequest;
import com.worksphere.stage.entity.ProjectStage;
import com.worksphere.stage.mapper.StageMapper;
import com.worksphere.stage.repository.ProjectStageRepository;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class StageService {

    private final ProjectStageRepository stageRepository;
    private final ProjectService projectService;
    private final WorkspaceAccessService workspaceAccessService;
    private final TaskRepository taskRepository;
    private final StageMapper stageMapper;

    @Autowired(required = false)
    private ActivityLogService activityLogService;
    @Autowired(required = false)
    private ProjectWriteAccessService projectWriteAccessService;

    @Transactional(readOnly = true)
    public List<StageResponse> listProjectStages(UUID projectId, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);

        return stageRepository.findAllByProjectIdOrderByPositionAscCreatedAtAsc(projectId)
                .stream()
                .map(stageMapper::toResponse)
                .toList();
    }

    @Transactional
    public StageResponse createStage(UUID projectId, CreateStageRequest request, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        requireStageWriteAccess(projectId, project.getWorkspace().getId(), currentUserId);

        String trimmedName = request.name().trim();
        if (stageRepository.existsByProjectIdAndNameIgnoreCase(projectId, trimmedName)) {
            throw new ConflictException("A stage with this name already exists in the project");
        }

        int nextPosition = stageRepository.findMaxPositionByProjectId(projectId) + 1;

        ProjectStage stage = ProjectStage.builder()
                .project(project)
                .name(trimmedName)
                .position(nextPosition)
                .done(Boolean.TRUE.equals(request.done()))
                .build();

        ProjectStage saved = stageRepository.saveAndFlush(stage);
        if (activityLogService != null) {
            activityLogService.recordByActorId(
                    project.getWorkspace(),
                    currentUserId,
                    "CREATED_STAGE",
                    "PROJECT",
                    project.getId(),
                    "Added stage \"" + saved.getName() + "\" to " + project.getName()
            );
        }
        return stageMapper.toResponse(saved);
    }

    @Transactional
    public StageResponse updateStage(UUID stageId, UpdateStageRequest request, UUID currentUserId) {
        ProjectStage stage = stageRepository.findByIdWithProject(stageId)
                .orElseThrow(() -> new ResourceNotFoundException("Stage not found"));
        requireStageWriteAccess(stage.getProject().getId(), stage.getProject().getWorkspace().getId(), currentUserId);

        String trimmedName = request.name().trim();
        UUID projectId = stage.getProject().getId();
        if (stageRepository.existsByProjectIdAndNameIgnoreCaseAndIdNot(projectId, trimmedName, stageId)) {
            throw new ConflictException("A stage with this name already exists in the project");
        }

        boolean nameChanged = !stage.getName().equals(trimmedName);
        stage.setName(trimmedName);
        if (request.done() != null) {
            stage.setDone(request.done());
        }

        ProjectStage saved = stageRepository.saveAndFlush(stage);
        if (nameChanged) {
            taskRepository.updateStatusForStage(stageId, saved.getName());
            if (activityLogService != null) {
                activityLogService.recordByActorId(
                        stage.getProject().getWorkspace(),
                        currentUserId,
                        "RENAMED_STAGE",
                        "PROJECT",
                        stage.getProject().getId(),
                        "Renamed stage to \"" + saved.getName() + "\" in " + stage.getProject().getName()
                );
            }
        }

        return stageMapper.toResponse(saved);
    }

    @Transactional
    public List<StageResponse> reorderStages(UUID projectId, ReorderStagesRequest request, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        requireStageWriteAccess(projectId, project.getWorkspace().getId(), currentUserId);

        List<ProjectStage> stages = stageRepository.findAllByProjectIdOrderByPositionAscCreatedAtAsc(projectId);
        Map<UUID, ProjectStage> stageMap = new HashMap<>();
        for (ProjectStage s : stages) {
            stageMap.put(s.getId(), s);
        }

        List<UUID> orderedIds = request.stageIds();
        if (orderedIds.size() != stages.size() || !stageMap.keySet().containsAll(orderedIds)) {
            throw new BadRequestException("Stage IDs list must include all stages in the project");
        }

        for (int i = 0; i < orderedIds.size(); i++) {
            ProjectStage stage = stageMap.get(orderedIds.get(i));
            stage.setPosition(i);
        }

        stageRepository.saveAll(stages);
        return stageRepository.findAllByProjectIdOrderByPositionAscCreatedAtAsc(projectId)
                .stream()
                .map(stageMapper::toResponse)
                .toList();
    }

    @Transactional
    public void deleteStage(UUID stageId, UUID currentUserId) {
        ProjectStage stage = stageRepository.findByIdWithProject(stageId)
                .orElseThrow(() -> new ResourceNotFoundException("Stage not found"));
        requireStageWriteAccess(stage.getProject().getId(), stage.getProject().getWorkspace().getId(), currentUserId);

        if (taskRepository.existsByStageId(stageId)) {
            throw new BadRequestException("Move or delete all tasks in this stage before deleting it");
        }

        String stageName = stage.getName();
        String projectName = stage.getProject().getName();
        UUID deletedProjectId = stage.getProject().getId();
        var workspace = stage.getProject().getWorkspace();
        stageRepository.delete(stage);
        if (activityLogService != null) {
            activityLogService.recordByActorId(
                    workspace,
                    currentUserId,
                    "DELETED_STAGE",
                    "PROJECT",
                    deletedProjectId,
                    "Deleted stage \"" + stageName + "\" from " + projectName
            );
        }
    }

    private void requireStageWriteAccess(UUID projectId, UUID workspaceId, UUID currentUserId) {
        if (projectWriteAccessService != null) {
            projectWriteAccessService.requireWriteAccess(projectId, workspaceId, currentUserId);
        } else {
            workspaceAccessService.requireMembership(workspaceId, currentUserId);
        }
    }
}
