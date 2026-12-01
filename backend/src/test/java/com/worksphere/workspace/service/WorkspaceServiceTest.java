package com.worksphere.workspace.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.enums.UserStatus;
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
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class WorkspaceServiceTest {

    @Mock
    private WorkspaceRepository workspaceRepository;
    @Mock
    private WorkspaceMemberRepository memberRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private WorkspaceAccessService accessService;

    private WorkspaceService workspaceService;

    private User owner;
    private User memberUser;
    private Workspace workspace;
    private UUID ownerId;
    private UUID memberUserId;
    private UUID workspaceId;

    @BeforeEach
    void setUp() {
        workspaceService = new WorkspaceService(
                workspaceRepository,
                memberRepository,
                userRepository,
                accessService,
                new WorkspaceMapper()
        );

        ownerId = UUID.randomUUID();
        memberUserId = UUID.randomUUID();
        workspaceId = UUID.randomUUID();

        owner = User.builder()
                .id(ownerId)
                .name("Alice Owner")
                .email("alice@worksphere.io")
                .role(Role.WORKSPACE_ADMIN)
                .status(UserStatus.ACTIVE)
                .build();

        memberUser = User.builder()
                .id(memberUserId)
                .name("Bob Member")
                .email("bob@worksphere.io")
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .build();

        workspace = Workspace.builder()
                .id(workspaceId)
                .name("Engineering")
                .description("Engineering workspace")
                .owner(owner)
                .deleted(false)
                .createdAt(Instant.now())
                .build();
    }

    @Test
    void createWorkspace_assignsOwnerAsWorkspaceAdmin() {
        CreateWorkspaceRequest request = new CreateWorkspaceRequest("Engineering", "Desc");
        when(userRepository.findById(ownerId)).thenReturn(Optional.of(owner));
        when(workspaceRepository.save(any(Workspace.class))).thenAnswer(inv -> {
            Workspace w = inv.getArgument(0);
            w.setId(workspaceId);
            w.setCreatedAt(Instant.now());
            return w;
        });

        WorkspaceResponse response = workspaceService.createWorkspace(request, ownerId);

        assertThat(response.id()).isEqualTo(workspaceId);
        assertThat(response.name()).isEqualTo("Engineering");
        assertThat(response.currentUserRole()).isEqualTo(Role.WORKSPACE_ADMIN);

        ArgumentCaptor<WorkspaceMember> captor = ArgumentCaptor.forClass(WorkspaceMember.class);
        verify(memberRepository).save(captor.capture());
        assertThat(captor.getValue().getUser().getId()).isEqualTo(ownerId);
        assertThat(captor.getValue().getRole()).isEqualTo(Role.WORKSPACE_ADMIN);
    }

    @Test
    void updateWorkspace_updatesNameAndDescription() {
        UpdateWorkspaceRequest request = new UpdateWorkspaceRequest("New Engineering", "Updated Desc");
        WorkspaceMember adminMember = WorkspaceMember.builder()
                .workspace(workspace)
                .user(owner)
                .role(Role.WORKSPACE_ADMIN)
                .build();

        when(accessService.requireAnyRole(workspaceId, ownerId, Set.of(Role.WORKSPACE_ADMIN)))
                .thenReturn(adminMember);
        when(accessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);
        when(workspaceRepository.save(any(Workspace.class))).thenAnswer(inv -> inv.getArgument(0));

        WorkspaceResponse response = workspaceService.updateWorkspace(workspaceId, request, ownerId);

        assertThat(response.name()).isEqualTo("New Engineering");
        assertThat(response.description()).isEqualTo("Updated Desc");
    }

    @Test
    void deleteWorkspace_throwsForbiddenIfNotOwner() {
        when(accessService.requireMembership(workspaceId, memberUserId))
                .thenReturn(WorkspaceMember.builder().workspace(workspace).user(memberUser).role(Role.WORKSPACE_ADMIN).build());
        when(accessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);

        assertThatThrownBy(() -> workspaceService.deleteWorkspace(workspaceId, memberUserId))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("Only the workspace owner");
    }

    @Test
    void deleteWorkspace_softDeletesWhenCalledByOwner() {
        when(accessService.requireMembership(workspaceId, ownerId))
                .thenReturn(WorkspaceMember.builder().workspace(workspace).user(owner).role(Role.WORKSPACE_ADMIN).build());
        when(accessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);

        workspaceService.deleteWorkspace(workspaceId, ownerId);

        assertThat(workspace.isDeleted()).isTrue();
        verify(workspaceRepository).save(workspace);
    }

    @Test
    void updateMemberRole_rejectsChangingOwnerRole() {
        when(accessService.requireAnyRole(workspaceId, ownerId, Set.of(Role.WORKSPACE_ADMIN)))
                .thenReturn(WorkspaceMember.builder().workspace(workspace).user(owner).role(Role.WORKSPACE_ADMIN).build());
        when(accessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);

        UpdateMemberRoleRequest request = new UpdateMemberRoleRequest(Role.TEAM_MEMBER);
        assertThatThrownBy(() -> workspaceService.updateMemberRole(workspaceId, ownerId, request, ownerId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("owner");
    }

    @Test
    void updateMemberRole_updatesTargetMemberRole() {
        WorkspaceMember target = WorkspaceMember.builder()
                .id(UUID.randomUUID())
                .workspace(workspace)
                .user(memberUser)
                .role(Role.TEAM_MEMBER)
                .joinedAt(Instant.now())
                .build();

        when(accessService.requireAnyRole(workspaceId, ownerId, Set.of(Role.WORKSPACE_ADMIN)))
                .thenReturn(WorkspaceMember.builder().workspace(workspace).user(owner).role(Role.WORKSPACE_ADMIN).build());
        when(accessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);
        when(memberRepository.findByWorkspaceIdAndUserId(workspaceId, memberUserId)).thenReturn(Optional.of(target));
        when(memberRepository.save(any(WorkspaceMember.class))).thenAnswer(inv -> inv.getArgument(0));

        WorkspaceMemberResponse response = workspaceService.updateMemberRole(
                workspaceId, memberUserId, new UpdateMemberRoleRequest(Role.PROJECT_MANAGER), ownerId);

        assertThat(response.role()).isEqualTo(Role.PROJECT_MANAGER);
    }

    @Test
    void removeMember_rejectsRemovingOwner() {
        when(accessService.requireMembership(workspaceId, ownerId))
                .thenReturn(WorkspaceMember.builder().workspace(workspace).user(owner).role(Role.WORKSPACE_ADMIN).build());
        when(accessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);

        assertThatThrownBy(() -> workspaceService.removeMember(workspaceId, ownerId, ownerId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("owner");
    }

    @Test
    void removeMember_deletesMember() {
        WorkspaceMember target = WorkspaceMember.builder()
                .id(UUID.randomUUID())
                .workspace(workspace)
                .user(memberUser)
                .role(Role.TEAM_MEMBER)
                .joinedAt(Instant.now())
                .build();

        when(accessService.requireMembership(workspaceId, ownerId))
                .thenReturn(WorkspaceMember.builder().workspace(workspace).user(owner).role(Role.WORKSPACE_ADMIN).build());
        when(accessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);
        when(memberRepository.findByWorkspaceIdAndUserId(workspaceId, memberUserId)).thenReturn(Optional.of(target));

        workspaceService.removeMember(workspaceId, memberUserId, ownerId);

        verify(memberRepository).delete(target);
    }
}
