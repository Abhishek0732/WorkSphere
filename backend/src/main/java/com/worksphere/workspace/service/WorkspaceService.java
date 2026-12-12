package com.worksphere.workspace.service;

import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.dto.CreateWorkspaceRequest;
import com.worksphere.workspace.dto.UpdateMemberRoleRequest;
import com.worksphere.workspace.dto.UpdateWorkspaceRequest;
import com.worksphere.workspace.dto.WorkspaceMemberResponse;
import com.worksphere.workspace.dto.WorkspaceResponse;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.mapper.WorkspaceMapper;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.repository.WorkspaceRepository;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class WorkspaceService {

    private static final Set<Role> WORKSPACE_ADMINS = Set.of(Role.WORKSPACE_ADMIN);

    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository memberRepository;
    private final UserRepository userRepository;
    private final WorkspaceAccessService accessService;
    private final WorkspaceMapper mapper;

    @Autowired(required = false)
    private ActivityLogService activityLogService;

    @Transactional
    public WorkspaceResponse createWorkspace(CreateWorkspaceRequest request, UUID currentUserId) {
        User owner = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Workspace workspace = Workspace.builder()
                .name(request.name().trim())
                .description(trimOrNull(request.description()))
                .owner(owner)
                .deleted(false)
                .build();
        Workspace saved = workspaceRepository.save(workspace);

        WorkspaceMember membership = WorkspaceMember.builder()
                .workspace(saved)
                .user(owner)
                .role(Role.WORKSPACE_ADMIN)
                .build();
        memberRepository.save(membership);

        if (activityLogService != null) {
            activityLogService.record(saved, owner, "CREATED_WORKSPACE", "WORKSPACE", saved.getId(),
                    "Created workspace \"" + saved.getName() + "\"");
        }
        return mapper.toResponse(saved, Role.WORKSPACE_ADMIN);
    }

    @Transactional(readOnly = true)
    public PagedResponse<WorkspaceResponse> listWorkspaces(UUID currentUserId, Pageable pageable) {
        Page<Workspace> page = workspaceRepository.findAllActiveForUser(currentUserId, pageable);
        if (page.isEmpty()) {
            return PagedResponse.from(page.map(w -> mapper.toResponse(w, null)));
        }

        Map<UUID, Role> roleMap = memberRepository
                .findAllByUserIdAndWorkspaceIds(
                        currentUserId,
                        page.getContent().stream().map(Workspace::getId).toList()
                )
                .stream()
                .collect(Collectors.toMap(wm -> wm.getWorkspace().getId(), WorkspaceMember::getRole));

        return PagedResponse.from(page.map(w -> mapper.toResponse(w, roleMap.get(w.getId()))));
    }

    @Transactional(readOnly = true)
    public WorkspaceResponse getWorkspace(UUID workspaceId, UUID currentUserId) {
        WorkspaceMember member = accessService.requireMembership(workspaceId, currentUserId);
        Workspace workspace = accessService.requireActiveWorkspace(workspaceId);
        return mapper.toResponse(workspace, member.getRole());
    }

    @Transactional
    public WorkspaceResponse updateWorkspace(UUID workspaceId, UpdateWorkspaceRequest request, UUID currentUserId) {
        WorkspaceMember member = accessService.requireAnyRole(workspaceId, currentUserId, WORKSPACE_ADMINS);
        Workspace workspace = accessService.requireActiveWorkspace(workspaceId);

        workspace.setName(request.name().trim());
        workspace.setDescription(trimOrNull(request.description()));
        Workspace saved = workspaceRepository.save(workspace);
        if (activityLogService != null) {
            activityLogService.recordByActorId(saved, currentUserId, "UPDATED_WORKSPACE", "WORKSPACE", saved.getId(),
                    "Updated workspace settings");
        }
        return mapper.toResponse(saved, member.getRole());
    }

    @Transactional
    public void deleteWorkspace(UUID workspaceId, UUID currentUserId) {
        accessService.requireMembership(workspaceId, currentUserId);
        Workspace workspace = accessService.requireActiveWorkspace(workspaceId);

        if (!workspace.getOwner().getId().equals(currentUserId)) {
            throw new ForbiddenException("Only the workspace owner can delete this workspace");
        }
        workspace.setDeleted(true);
        workspaceRepository.save(workspace);
    }

    @Transactional(readOnly = true)
    public PagedResponse<WorkspaceMemberResponse> listMembers(UUID workspaceId,
                                                              UUID currentUserId,
                                                              Pageable pageable) {
        accessService.requireMembership(workspaceId, currentUserId);
        Page<WorkspaceMemberResponse> page = memberRepository
                .findAllByWorkspaceIdWithUser(workspaceId, pageable)
                .map(mapper::toMemberResponse);
        return PagedResponse.from(page);
    }

    @Transactional
    public WorkspaceMemberResponse updateMemberRole(UUID workspaceId,
                                                    UUID targetUserId,
                                                    UpdateMemberRoleRequest request,
                                                    UUID currentUserId) {
        accessService.requireAnyRole(workspaceId, currentUserId, WORKSPACE_ADMINS);
        accessService.validateAssignableRole(request.role());

        Workspace workspace = accessService.requireActiveWorkspace(workspaceId);
        if (workspace.getOwner().getId().equals(targetUserId)) {
            throw new BadRequestException("Cannot change the workspace owner's role");
        }

        WorkspaceMember target = memberRepository.findByWorkspaceIdAndUserId(workspaceId, targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Workspace member not found"));
        target.setRole(request.role());
        WorkspaceMember saved = memberRepository.save(target);
        if (activityLogService != null) {
            activityLogService.recordByActorId(workspace, currentUserId, "UPDATED_MEMBER_ROLE", "WORKSPACE", workspaceId,
                    "Changed " + target.getUser().getName() + "'s role to " + request.role().name());
        }
        return mapper.toMemberResponse(saved);
    }

    @Transactional
    public void removeMember(UUID workspaceId, UUID targetUserId, UUID currentUserId) {
        WorkspaceMember caller = accessService.requireMembership(workspaceId, currentUserId);
        boolean leavingSelf = currentUserId.equals(targetUserId);
        if (!leavingSelf && caller.getRole() != Role.WORKSPACE_ADMIN) {
            throw new ForbiddenException("Only workspace admins can remove other members");
        }

        Workspace workspace = accessService.requireActiveWorkspace(workspaceId);
        if (workspace.getOwner().getId().equals(targetUserId)) {
            throw new BadRequestException("Workspace owner cannot be removed");
        }

        WorkspaceMember target = memberRepository.findByWorkspaceIdAndUserId(workspaceId, targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Workspace member not found"));
        String removedName = target.getUser().getName();
        memberRepository.delete(target);
        if (activityLogService != null) {
            String action = leavingSelf ? "LEFT_WORKSPACE" : "REMOVED_MEMBER";
            String detail = leavingSelf ? removedName + " left the workspace" : "Removed " + removedName + " from workspace";
            activityLogService.recordByActorId(workspace, currentUserId, action, "WORKSPACE", workspaceId, detail);
        }
    }

    private String trimOrNull(String value) {
        return value == null ? null : value.trim();
    }
}
