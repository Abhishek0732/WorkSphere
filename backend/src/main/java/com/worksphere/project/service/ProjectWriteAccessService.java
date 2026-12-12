package com.worksphere.project.service;

import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.project.enums.ProjectMemberRole;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.user.enums.Role;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Enforces workspace membership and rejects write operations from project-level VIEWER accounts.
 */
@Service
@RequiredArgsConstructor
public class ProjectWriteAccessService {

    private final WorkspaceAccessService workspaceAccessService;
    private final ProjectMemberRepository projectMemberRepository;

    @Transactional(readOnly = true)
    public WorkspaceMember requireWriteAccess(UUID projectId, UUID workspaceId, UUID userId) {
        WorkspaceMember wsMember = workspaceAccessService.requireMembership(workspaceId, userId);
        if (wsMember.getRole() == Role.WORKSPACE_ADMIN) {
            return wsMember;
        }
        projectMemberRepository.findByProjectIdAndUserId(projectId, userId).ifPresent(pm -> {
            if (pm.getRole() == ProjectMemberRole.VIEWER) {
                throw new ForbiddenException("Project viewers have read-only access");
            }
        });
        return wsMember;
    }
}
