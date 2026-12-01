package com.worksphere.workspace.service;

import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.user.enums.Role;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.repository.WorkspaceRepository;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Enforces workspace membership and role-based permissions across workspace-scoped operations.
 */
@Service
@RequiredArgsConstructor
public class WorkspaceAccessService {

    private static final Set<Role> ASSIGNABLE_WORKSPACE_ROLES = Set.of(
            Role.WORKSPACE_ADMIN,
            Role.PROJECT_MANAGER,
            Role.TEAM_MEMBER
    );

    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;

    @Transactional(readOnly = true)
    public Workspace requireActiveWorkspace(UUID workspaceId) {
        return workspaceRepository.findActiveByIdWithOwner(workspaceId)
                .orElseThrow(() -> new ResourceNotFoundException("Workspace not found"));
    }

    @Transactional(readOnly = true)
    public WorkspaceMember requireMembership(UUID workspaceId, UUID userId) {
        requireActiveWorkspace(workspaceId);
        return workspaceMemberRepository.findByWorkspaceIdAndUserId(workspaceId, userId)
                .orElseThrow(() -> new ForbiddenException("Access denied: not a workspace member"));
    }

    @Transactional(readOnly = true)
    public WorkspaceMember requireAnyRole(UUID workspaceId, UUID userId, Set<Role> allowedRoles) {
        WorkspaceMember membership = requireMembership(workspaceId, userId);
        if (!allowedRoles.contains(membership.getRole())) {
            throw new ForbiddenException("Access denied: insufficient workspace role");
        }
        return membership;
    }

    public void validateAssignableRole(Role role) {
        if (role == null || !ASSIGNABLE_WORKSPACE_ROLES.contains(role)) {
            throw new BadRequestException("Unsupported workspace role: " + role);
        }
    }
}
