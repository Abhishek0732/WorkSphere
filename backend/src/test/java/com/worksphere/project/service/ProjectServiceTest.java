package com.worksphere.project.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.project.dto.AddProjectMemberRequest;
import com.worksphere.project.dto.CreateProjectRequest;
import com.worksphere.project.dto.ProjectMemberResponse;
import com.worksphere.project.dto.ProjectResponse;
import com.worksphere.project.entity.Project;
import com.worksphere.project.entity.ProjectMember;
import com.worksphere.project.enums.ProjectMemberRole;
import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.project.mapper.ProjectMapper;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.project.repository.ProjectRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.enums.UserStatus;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

@ExtendWith(MockitoExtension.class)
class ProjectServiceTest {

    @Mock
    private ProjectRepository projectRepository;
    @Mock
    private ProjectMemberRepository projectMemberRepository;
    @Mock
    private WorkspaceMemberRepository workspaceMemberRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private WorkspaceAccessService workspaceAccessService;

    private ProjectService projectService;

    private User creator;
    private Workspace workspace;
    private UUID creatorId;
    private UUID workspaceId;
    private UUID projectId;

    @BeforeEach
    void setUp() {
        projectService = new ProjectService(
                projectRepository,
                projectMemberRepository,
                workspaceMemberRepository,
                userRepository,
                workspaceAccessService,
                new ProjectMapper()
        );

        creatorId = UUID.randomUUID();
        workspaceId = UUID.randomUUID();
        projectId = UUID.randomUUID();

        creator = User.builder()
                .id(creatorId)
                .name("Alice")
                .email("alice@worksphere.io")
                .role(Role.WORKSPACE_ADMIN)
                .status(UserStatus.ACTIVE)
                .build();

        workspace = Workspace.builder()
                .id(workspaceId)
                .name("Engineering")
                .owner(creator)
                .deleted(false)
                .build();
    }

    @Test
    void createProject_assignsCreatorAsProjectManagerWhenManagerIdOmitted() {
        CreateProjectRequest request = new CreateProjectRequest(
                "Backend API", "Core REST API", ProjectStatus.PLANNED, LocalDate.now(), LocalDate.now().plusMonths(2), null);

        when(workspaceAccessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);
        when(userRepository.findById(creatorId)).thenReturn(Optional.of(creator));
        when(projectRepository.save(any(Project.class))).thenAnswer(inv -> {
            Project p = inv.getArgument(0);
            p.setId(projectId);
            p.setCreatedAt(Instant.now());
            return p;
        });

        ProjectResponse response = projectService.createProject(workspaceId, request, creatorId);

        assertThat(response.id()).isEqualTo(projectId);
        assertThat(response.name()).isEqualTo("Backend API");
        assertThat(response.managerId()).isEqualTo(creatorId);
        assertThat(response.managerName()).isEqualTo("Alice");

        ArgumentCaptor<ProjectMember> captor = ArgumentCaptor.forClass(ProjectMember.class);
        verify(projectMemberRepository).save(captor.capture());
        assertThat(captor.getValue().getRole()).isEqualTo(ProjectMemberRole.MANAGER);
        assertThat(captor.getValue().getUser().getId()).isEqualTo(creatorId);
    }

    @Test
    void createProject_assignsSelectedWorkspaceMemberAsProjectManager() {
        UUID bobId = UUID.randomUUID();
        User bob = User.builder()
                .id(bobId)
                .name("Bob")
                .email("bob@worksphere.io")
                .role(Role.TEAM_MEMBER)
                .status(UserStatus.ACTIVE)
                .build();

        CreateProjectRequest request = new CreateProjectRequest(
                "Mobile App", "iOS & Android", ProjectStatus.PLANNED, null, null, bobId);

        when(workspaceAccessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);
        when(userRepository.findById(creatorId)).thenReturn(Optional.of(creator));
        when(workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, bobId)).thenReturn(true);
        when(userRepository.findById(bobId)).thenReturn(Optional.of(bob));
        when(projectRepository.save(any(Project.class))).thenAnswer(inv -> {
            Project p = inv.getArgument(0);
            p.setId(projectId);
            p.setCreatedAt(Instant.now());
            return p;
        });

        ProjectResponse response = projectService.createProject(workspaceId, request, creatorId);

        assertThat(response.managerId()).isEqualTo(bobId);
        assertThat(response.managerName()).isEqualTo("Bob");

        ArgumentCaptor<ProjectMember> captor = ArgumentCaptor.forClass(ProjectMember.class);
        verify(projectMemberRepository, times(2)).save(captor.capture());
        List<ProjectMember> savedMembers = captor.getAllValues();
        assertThat(savedMembers).anyMatch(m -> m.getUser().getId().equals(bobId) && m.getRole() == ProjectMemberRole.MANAGER);
        assertThat(savedMembers).anyMatch(m -> m.getUser().getId().equals(creatorId) && m.getRole() == ProjectMemberRole.MEMBER);
    }

    @Test
    void createProject_rejectsManagerOutsideWorkspace() {
        UUID outsiderId = UUID.randomUUID();
        CreateProjectRequest request = new CreateProjectRequest(
                "External Lead", "Desc", ProjectStatus.PLANNED, null, null, outsiderId);

        when(workspaceAccessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);
        when(userRepository.findById(creatorId)).thenReturn(Optional.of(creator));
        when(workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, outsiderId)).thenReturn(false);

        assertThatThrownBy(() -> projectService.createProject(workspaceId, request, creatorId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("member of the workspace");
    }

    @Test
    void createProject_throwsWhenEndDateIsBeforeStartDate() {
        CreateProjectRequest request = new CreateProjectRequest(
                "Invalid Dates", "Desc", ProjectStatus.PLANNED, LocalDate.now().plusDays(10), LocalDate.now(), null);

        when(workspaceAccessService.requireActiveWorkspace(workspaceId)).thenReturn(workspace);

        assertThatThrownBy(() -> projectService.createProject(workspaceId, request, creatorId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("end date cannot be earlier");
    }

    @Test
    void addMember_requiresPriorWorkspaceMembership() {
        Project project = Project.builder().id(projectId).workspace(workspace).build();
        UUID externalUserId = UUID.randomUUID();

        when(projectRepository.findActiveByIdWithWorkspace(projectId)).thenReturn(Optional.of(project));
        when(workspaceAccessService.requireMembership(workspaceId, creatorId))
                .thenReturn(WorkspaceMember.builder().workspace(workspace).user(creator).role(Role.WORKSPACE_ADMIN).build());
        when(workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, externalUserId)).thenReturn(false);

        AddProjectMemberRequest request = new AddProjectMemberRequest(externalUserId, ProjectMemberRole.MEMBER);

        assertThatThrownBy(() -> projectService.addMember(projectId, request, creatorId))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("must be a member of the workspace");
    }

    @Test
    void addMember_succeedsForValidWorkspaceMember() {
        Project project = Project.builder().id(projectId).workspace(workspace).build();
        UUID targetUserId = UUID.randomUUID();
        User targetUser = User.builder().id(targetUserId).name("Bob").email("bob@worksphere.io").build();

        when(projectRepository.findActiveByIdWithWorkspace(projectId)).thenReturn(Optional.of(project));
        when(workspaceAccessService.requireMembership(workspaceId, creatorId))
                .thenReturn(WorkspaceMember.builder().workspace(workspace).user(creator).role(Role.WORKSPACE_ADMIN).build());
        when(workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, targetUserId)).thenReturn(true);
        when(projectMemberRepository.existsByProjectIdAndUserId(projectId, targetUserId)).thenReturn(false);
        when(userRepository.findById(targetUserId)).thenReturn(Optional.of(targetUser));
        when(projectMemberRepository.save(any(ProjectMember.class))).thenAnswer(inv -> {
            ProjectMember pm = inv.getArgument(0);
            pm.setId(UUID.randomUUID());
            pm.setJoinedAt(Instant.now());
            return pm;
        });

        ProjectMemberResponse response = projectService.addMember(
                projectId, new AddProjectMemberRequest(targetUserId, ProjectMemberRole.MEMBER), creatorId);

        assertThat(response.userId()).isEqualTo(targetUserId);
        assertThat(response.role()).isEqualTo(ProjectMemberRole.MEMBER);
    }

    @Test
    void listWorkspaceProjects_forwardsManagerFilterAndHydratesLead() {
        UUID leadId = UUID.randomUUID();
        User lead = User.builder().id(leadId).name("Priya").email("priya@worksphere.io").build();
        Project proj = Project.builder()
                .id(projectId)
                .workspace(workspace)
                .name("Platform API")
                .status(ProjectStatus.IN_PROGRESS)
                .deleted(false)
                .createdAt(Instant.now())
                .build();
        ProjectMember managerMembership = ProjectMember.builder()
                .id(UUID.randomUUID())
                .project(proj)
                .user(lead)
                .role(ProjectMemberRole.MANAGER)
                .build();

        Pageable pageable = PageRequest.of(0, 9);
        when(projectRepository.findAllActiveByWorkspaceId(workspaceId, ProjectStatus.IN_PROGRESS, "api", leadId, pageable))
                .thenReturn(new PageImpl<>(List.of(proj), pageable, 1));
        when(projectMemberRepository.findManagersByProjectIds(List.of(projectId)))
                .thenReturn(List.of(managerMembership));

        var result = projectService.listWorkspaceProjects(
                workspaceId, ProjectStatus.IN_PROGRESS, "  api  ", leadId, creatorId, pageable);

        assertThat(result.content()).hasSize(1);
        assertThat(result.content().get(0).managerId()).isEqualTo(leadId);
        assertThat(result.content().get(0).managerName()).isEqualTo("Priya");
    }

    @Test
    void listWorkspaceProjects_routesLeadSortToLeadQuery() {
        Pageable leadAsc = PageRequest.of(0, 12, Sort.by(Sort.Direction.ASC, "lead"));
        Pageable unsorted = PageRequest.of(0, 12);

        when(projectRepository.findAllActiveByWorkspaceIdOrderByLeadAsc(workspaceId, null, null, null, unsorted))
                .thenReturn(new PageImpl<>(List.of(), unsorted, 0));

        var result = projectService.listWorkspaceProjects(workspaceId, null, null, null, creatorId, leadAsc);
        assertThat(result.content()).isEmpty();
        verify(projectRepository).findAllActiveByWorkspaceIdOrderByLeadAsc(workspaceId, null, null, null, unsorted);
    }
}
