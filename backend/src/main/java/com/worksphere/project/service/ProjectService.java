package com.worksphere.project.service;

import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.project.dto.AddProjectMemberRequest;
import com.worksphere.project.dto.CreateProjectRequest;
import com.worksphere.project.dto.ProjectMemberResponse;
import com.worksphere.project.dto.ProjectResponse;
import com.worksphere.project.dto.UpdateProjectMemberRoleRequest;
import com.worksphere.project.dto.UpdateProjectRequest;
import com.worksphere.project.entity.Project;
import com.worksphere.project.entity.ProjectMember;
import com.worksphere.project.enums.ProjectMemberRole;
import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.project.mapper.ProjectMapper;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.project.repository.ProjectRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ProjectService {

    private static final Set<Role> PROJECT_CREATOR_ROLES = Set.of(Role.WORKSPACE_ADMIN, Role.PROJECT_MANAGER);

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final UserRepository userRepository;
    private final WorkspaceAccessService workspaceAccessService;
    private final ProjectMapper projectMapper;

    @Autowired(required = false)
    private ActivityLogService activityLogService;

    @Transactional
    public ProjectResponse createProject(UUID workspaceId, CreateProjectRequest request, UUID currentUserId) {
        workspaceAccessService.requireAnyRole(workspaceId, currentUserId, PROJECT_CREATOR_ROLES);
        Workspace workspace = workspaceAccessService.requireActiveWorkspace(workspaceId);
        validateTimeline(request.startDate(), request.endDate());

        User creator = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        UUID leadUserId = request.managerId() != null ? request.managerId() : currentUserId;
        User managerUser = creator;
        if (!leadUserId.equals(currentUserId)) {
            if (!workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, leadUserId)) {
                throw new BadRequestException("Project lead must be a member of the workspace");
            }
            managerUser = userRepository.findById(leadUserId)
                    .orElseThrow(() -> new ResourceNotFoundException("Selected project lead not found"));
        }

        Project project = Project.builder()
                .workspace(workspace)
                .name(request.name().trim())
                .projectKey(Project.deriveProjectKey(request.name()))
                .description(request.description() != null ? request.description().trim() : null)
                .status(request.status() != null ? request.status() : ProjectStatus.PLANNED)
                .startDate(request.startDate())
                .endDate(request.endDate())
                .deleted(false)
                .build();
        Project savedProject = projectRepository.save(project);

        ProjectMember managerMembership = ProjectMember.builder()
                .project(savedProject)
                .user(managerUser)
                .role(ProjectMemberRole.MANAGER)
                .build();
        projectMemberRepository.save(managerMembership);

        if (!leadUserId.equals(currentUserId)) {
            ProjectMember creatorMembership = ProjectMember.builder()
                    .project(savedProject)
                    .user(creator)
                    .role(ProjectMemberRole.MEMBER)
                    .build();
            projectMemberRepository.save(creatorMembership);
        }

        if (activityLogService != null) {
            activityLogService.record(workspace, creator, "CREATED_PROJECT", "PROJECT", savedProject.getId(),
                    "Created project \"" + savedProject.getName() + "\"");
        }

        return projectMapper.toResponse(savedProject, managerUser);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ProjectResponse> listWorkspaceProjects(UUID workspaceId,
                                                                ProjectStatus status,
                                                                String search,
                                                                UUID managerId,
                                                                UUID currentUserId,
                                                                Pageable pageable) {
        workspaceAccessService.requireMembership(workspaceId, currentUserId);
        String normalizedSearch = (search != null && !search.isBlank()) ? search.trim() : null;

        Sort.Order leadOrder = pageable.getSort().getOrderFor("lead");
        if (leadOrder == null) {
            leadOrder = pageable.getSort().getOrderFor("managerName");
        }

        Page<Project> projectPage;
        if (leadOrder != null) {
            Pageable unsorted = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize());
            projectPage = leadOrder.isAscending()
                    ? projectRepository.findAllActiveByWorkspaceIdOrderByLeadAsc(
                            workspaceId, status, normalizedSearch, managerId, unsorted)
                    : projectRepository.findAllActiveByWorkspaceIdOrderByLeadDesc(
                            workspaceId, status, normalizedSearch, managerId, unsorted);
        } else {
            projectPage = projectRepository.findAllActiveByWorkspaceId(
                    workspaceId, status, normalizedSearch, managerId, pageable);
        }

        List<UUID> projectIds = projectPage.getContent().stream().map(Project::getId).toList();
        Map<UUID, User> managerMap = new HashMap<>();
        if (!projectIds.isEmpty()) {
            for (ProjectMember pm : projectMemberRepository.findManagersByProjectIds(projectIds)) {
                managerMap.putIfAbsent(pm.getProject().getId(), pm.getUser());
            }
        }

        Page<ProjectResponse> responsePage = projectPage
                .map(p -> projectMapper.toResponse(p, managerMap.get(p.getId())));
        return PagedResponse.from(responsePage);
    }

    @Transactional(readOnly = true)
    public ProjectResponse getProject(UUID projectId, UUID currentUserId) {
        Project project = requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);
        User manager = resolvePrimaryManager(projectId);
        return projectMapper.toResponse(project, manager);
    }

    @Transactional
    public ProjectResponse updateProject(UUID projectId, UpdateProjectRequest request, UUID currentUserId) {
        Project project = requireActiveProject(projectId);
        requireProjectManagerOrWorkspaceAdmin(project, currentUserId);
        validateTimeline(request.startDate(), request.endDate());

        project.setName(request.name().trim());
        project.setDescription(request.description() != null ? request.description().trim() : null);
        project.setStatus(request.status());
        project.setStartDate(request.startDate());
        project.setEndDate(request.endDate());

        if (request.managerId() != null) {
            assignProjectLead(project, request.managerId());
        }

        Project saved = projectRepository.save(project);
        if (activityLogService != null) {
            activityLogService.recordByActorId(project.getWorkspace(), currentUserId, "UPDATED_PROJECT",
                    "PROJECT", projectId, "Updated project \"" + saved.getName() + "\" (" + saved.getStatus() + ")");
        }
        User manager = resolvePrimaryManager(projectId);
        return projectMapper.toResponse(saved, manager);
    }

    @Transactional
    public void deleteProject(UUID projectId, UUID currentUserId) {
        Project project = requireActiveProject(projectId);
        requireProjectManagerOrWorkspaceAdmin(project, currentUserId);

        project.setDeleted(true);
        projectRepository.save(project);
        if (activityLogService != null) {
            activityLogService.recordByActorId(project.getWorkspace(), currentUserId, "DELETED_PROJECT",
                    "PROJECT", projectId, "Deleted project \"" + project.getName() + "\"");
        }
    }

    @Transactional
    public ProjectMemberResponse addMember(UUID projectId, AddProjectMemberRequest request, UUID currentUserId) {
        Project project = requireActiveProject(projectId);
        requireProjectManagerOrWorkspaceAdmin(project, currentUserId);

        UUID targetUserId = request.userId();
        UUID workspaceId = project.getWorkspace().getId();

        if (!workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, targetUserId)) {
            throw new BadRequestException("User must be a member of the workspace before joining this project");
        }

        if (projectMemberRepository.existsByProjectIdAndUserId(projectId, targetUserId)) {
            throw new ConflictException("User is already a member of this project");
        }

        User targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        ProjectMember member = ProjectMember.builder()
                .project(project)
                .user(targetUser)
                .role(request.role())
                .build();

        ProjectMember saved = projectMemberRepository.save(member);
        if (activityLogService != null) {
            activityLogService.recordByActorId(project.getWorkspace(), currentUserId, "ADDED_PROJECT_MEMBER",
                    "PROJECT", projectId, "Added " + targetUser.getName() + " to project \"" + project.getName() + "\"");
        }
        return projectMapper.toMemberResponse(saved);
    }

    @Transactional
    public ProjectMemberResponse updateMemberRole(UUID projectId,
                                                  UUID targetUserId,
                                                  UpdateProjectMemberRoleRequest request,
                                                  UUID currentUserId) {
        Project project = requireActiveProject(projectId);
        requireProjectManagerOrWorkspaceAdmin(project, currentUserId);

        ProjectMember member = projectMemberRepository.findByProjectIdAndUserId(projectId, targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Project member not found"));
        member.setRole(request.role());
        return projectMapper.toMemberResponse(projectMemberRepository.save(member));
    }

    @Transactional
    public void removeMember(UUID projectId, UUID targetUserId, UUID currentUserId) {
        Project project = requireActiveProject(projectId);
        requireProjectManagerOrWorkspaceAdmin(project, currentUserId);

        ProjectMember member = projectMemberRepository.findByProjectIdAndUserId(projectId, targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Project member not found"));
        if (member.getRole() == ProjectMemberRole.MANAGER
                && projectMemberRepository.findManagersByProjectId(projectId).size() <= 1) {
            throw new BadRequestException("Project must retain at least one project manager");
        }
        projectMemberRepository.delete(member);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ProjectMemberResponse> listMembers(UUID projectId, UUID currentUserId, Pageable pageable) {
        Project project = requireActiveProject(projectId);
        workspaceAccessService.requireMembership(project.getWorkspace().getId(), currentUserId);

        Page<ProjectMemberResponse> page = projectMemberRepository.findAllByProjectIdWithUser(projectId, pageable)
                .map(projectMapper::toMemberResponse);
        return PagedResponse.from(page);
    }

    @Transactional(readOnly = true)
    public Project requireActiveProject(UUID projectId) {
        return projectRepository.findActiveByIdWithWorkspace(projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
    }

    private User resolvePrimaryManager(UUID projectId) {
        List<ProjectMember> managers = projectMemberRepository.findManagersByProjectId(projectId);
        return managers.isEmpty() ? null : managers.get(0).getUser();
    }

    private void assignProjectLead(Project project, UUID newManagerId) {
        UUID workspaceId = project.getWorkspace().getId();
        if (!workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, newManagerId)) {
            throw new BadRequestException("Project lead must be a member of the workspace");
        }

        User targetUser = userRepository.findById(newManagerId)
                .orElseThrow(() -> new ResourceNotFoundException("Selected project lead not found"));

        List<ProjectMember> currentManagers = projectMemberRepository.findManagersByProjectId(project.getId());
        for (ProjectMember existingManager : currentManagers) {
            if (!existingManager.getUser().getId().equals(newManagerId)) {
                existingManager.setRole(ProjectMemberRole.MEMBER);
                projectMemberRepository.save(existingManager);
            }
        }

        ProjectMember targetMembership = projectMemberRepository
                .findByProjectIdAndUserId(project.getId(), newManagerId)
                .orElseGet(() -> ProjectMember.builder()
                        .project(project)
                        .user(targetUser)
                        .build());
        targetMembership.setRole(ProjectMemberRole.MANAGER);
        projectMemberRepository.save(targetMembership);
    }

    private void requireProjectManagerOrWorkspaceAdmin(Project project, UUID userId) {
        WorkspaceMember wsMember = workspaceAccessService.requireMembership(project.getWorkspace().getId(), userId);
        if (wsMember.getRole() == Role.WORKSPACE_ADMIN) {
            return;
        }

        ProjectMember projMember = projectMemberRepository.findByProjectIdAndUserId(project.getId(), userId)
                .orElseThrow(() -> new ForbiddenException("You do not have access to manage this project"));

        if (projMember.getRole() != ProjectMemberRole.MANAGER) {
            throw new ForbiddenException("Only project managers or workspace admins can manage this project");
        }
    }

    private void validateTimeline(java.time.LocalDate startDate, java.time.LocalDate endDate) {
        if (startDate != null && endDate != null && endDate.isBefore(startDate)) {
            throw new BadRequestException("Project end date cannot be earlier than start date");
        }
    }
}
