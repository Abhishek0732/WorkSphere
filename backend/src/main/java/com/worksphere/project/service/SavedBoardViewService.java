package com.worksphere.project.service;

import com.worksphere.common.exception.ConflictException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.project.dto.CreateSavedViewRequest;
import com.worksphere.project.dto.SavedBoardViewDto;
import com.worksphere.project.entity.Project;
import com.worksphere.project.entity.SavedBoardView;
import com.worksphere.project.repository.SavedBoardViewRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SavedBoardViewService {

    private final SavedBoardViewRepository savedBoardViewRepository;
    private final ProjectService projectService;
    private final WorkspaceAccessService workspaceAccessService;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<SavedBoardViewDto> listViews(UUID projectId, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);
        return savedBoardViewRepository.findAllByUserIdAndProjectIdOrderByCreatedAtAsc(currentUserId, projectId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public SavedBoardViewDto createView(UUID projectId, CreateSavedViewRequest request, UUID currentUserId) {
        Project project = projectService.requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);

        String trimmedName = request.name().trim();
        if (savedBoardViewRepository.existsByUserIdAndProjectIdAndNameIgnoreCase(currentUserId, projectId, trimmedName)) {
            throw new ConflictException("A saved view named \"" + trimmedName + "\" already exists");
        }

        User user = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        SavedBoardView saved = savedBoardViewRepository.saveAndFlush(SavedBoardView.builder()
                .user(user)
                .project(project)
                .name(trimmedName)
                .filtersJson(request.filtersJson())
                .build());
        return toDto(saved);
    }

    @Transactional
    public void deleteView(UUID viewId, UUID currentUserId) {
        SavedBoardView view = savedBoardViewRepository.findById(viewId)
                .orElseThrow(() -> new ResourceNotFoundException("Saved view not found"));
        if (!view.getUser().getId().equals(currentUserId)) {
            throw new ForbiddenException("You can only delete your own saved views");
        }
        savedBoardViewRepository.delete(view);
    }

    private SavedBoardViewDto toDto(SavedBoardView v) {
        return new SavedBoardViewDto(v.getId(), v.getProject().getId(), v.getName(), v.getFiltersJson(), v.getCreatedAt());
    }
}
