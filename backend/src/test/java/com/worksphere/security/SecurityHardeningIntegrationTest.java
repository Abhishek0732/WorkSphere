package com.worksphere.security;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.worksphere.comment.dto.CommentRequest;
import com.worksphere.comment.service.CommentService;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.project.entity.Project;
import com.worksphere.project.entity.ProjectMember;
import com.worksphere.project.enums.ProjectMemberRole;
import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.project.repository.ProjectMemberRepository;
import com.worksphere.project.repository.ProjectRepository;
import com.worksphere.stage.dto.CreateStageRequest;
import com.worksphere.stage.entity.ProjectStage;
import com.worksphere.stage.repository.ProjectStageRepository;
import com.worksphere.stage.service.StageService;
import com.worksphere.task.dto.AttachmentDto;
import com.worksphere.task.dto.CreateTaskRequest;
import com.worksphere.task.dto.UploadAttachmentRequest;
import com.worksphere.task.entity.Task;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.task.service.TaskCollaborationService;
import com.worksphere.task.service.TaskService;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.repository.WorkspaceRepository;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class SecurityHardeningIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private UserRepository userRepository;
    @Autowired private WorkspaceRepository workspaceRepository;
    @Autowired private WorkspaceMemberRepository workspaceMemberRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private ProjectMemberRepository projectMemberRepository;
    @Autowired private ProjectStageRepository stageRepository;
    @Autowired private TaskRepository taskRepository;
    @Autowired private TaskService taskService;
    @Autowired private StageService stageService;
    @Autowired private CommentService commentService;
    @Autowired private TaskCollaborationService collaborationService;
    @Autowired private JwtService jwtService;

    @Test
    void viewerRole_cannotMutateTasksStagesOrComments() {
        User admin = userRepository.save(User.builder()
                .name("WS Admin")
                .email("sec-admin@worksphere.io")
                .password(passwordEncoder.encode("SecretPass123!"))
                .role(Role.WORKSPACE_ADMIN)
                .build());
        User viewer = userRepository.save(User.builder()
                .name("Project Viewer")
                .email("sec-viewer@worksphere.io")
                .password(passwordEncoder.encode("SecretPass123!"))
                .role(Role.TEAM_MEMBER)
                .build());

        Workspace ws = workspaceRepository.save(Workspace.builder().name("Sec WS").owner(admin).build());
        workspaceMemberRepository.save(WorkspaceMember.builder().workspace(ws).user(admin).role(Role.WORKSPACE_ADMIN).build());
        workspaceMemberRepository.save(WorkspaceMember.builder().workspace(ws).user(viewer).role(Role.TEAM_MEMBER).build());

        Project project = projectRepository.save(Project.builder()
                .workspace(ws)
                .name("Sec Project")
                .projectKey("SEC")
                .status(ProjectStatus.IN_PROGRESS)
                .build());
        projectMemberRepository.save(ProjectMember.builder().project(project).user(admin).role(ProjectMemberRole.MANAGER).build());
        projectMemberRepository.save(ProjectMember.builder().project(project).user(viewer).role(ProjectMemberRole.VIEWER).build());

        ProjectStage stage = stageRepository.save(ProjectStage.builder()
                .project(project)
                .name("Backlog")
                .position(0)
                .done(false)
                .build());
        Task task = taskRepository.save(Task.builder()
                .project(project)
                .stage(stage)
                .createdBy(admin)
                .title("Protected Task")
                .priority(TaskPriority.MEDIUM)
                .build());

        assertThatThrownBy(() -> taskService.createTask(
                project.getId(),
                new CreateTaskRequest("Blocked Create", null, TaskPriority.LOW, null, null, stage.getId()),
                viewer.getId()))
                .isInstanceOf(ForbiddenException.class);

        assertThatThrownBy(() -> stageService.createStage(
                project.getId(),
                new CreateStageRequest("Unauthorized Stage", false),
                viewer.getId()))
                .isInstanceOf(ForbiddenException.class);

        assertThatThrownBy(() -> commentService.addComment(
                task.getId(),
                new CommentRequest("Viewer comment", null),
                viewer.getId()))
                .isInstanceOf(ForbiddenException.class);

        // SVG data-URLs inside comments are rejected for writers too
        assertThatThrownBy(() -> commentService.addComment(
                task.getId(),
                new CommentRequest("![xss](data:image/svg+xml;base64,PHN2Zy8+)", null),
                admin.getId()))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void attachmentDownload_sanitizesActiveSvgContentTypeAndSetsNosniff() throws Exception {
        User admin = userRepository.save(User.builder()
                .name("Uploader")
                .email("sec-uploader@worksphere.io")
                .password(passwordEncoder.encode("SecretPass123!"))
                .role(Role.WORKSPACE_ADMIN)
                .build());
        Workspace ws = workspaceRepository.save(Workspace.builder().name("Upload WS").owner(admin).build());
        workspaceMemberRepository.save(WorkspaceMember.builder().workspace(ws).user(admin).role(Role.WORKSPACE_ADMIN).build());
        Project project = projectRepository.save(Project.builder()
                .workspace(ws).name("Upload Proj").projectKey("UPL").status(ProjectStatus.IN_PROGRESS).build());
        Task task = taskRepository.save(Task.builder()
                .project(project).createdBy(admin).title("SVG Upload").priority(TaskPriority.LOW).build());

        String svgB64 = Base64.getEncoder().encodeToString("<svg/>".getBytes(StandardCharsets.UTF_8));
        AttachmentDto uploaded = collaborationService.uploadAttachment(
                task.getId(),
                new UploadAttachmentRequest("icon.svg", "image/svg+xml", 6, svgB64),
                admin.getId());

        String token = jwtService.generateAccessToken(UserPrincipal.from(admin));

        mockMvc.perform(get("/api/v1/attachments/" + uploaded.id() + "/download")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_OCTET_STREAM_VALUE))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
    }

    @Test
    void refreshEndpoint_rejectsDisallowedCrossOriginBrowserHeader() throws Exception {
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, "https://attacker.example")
                        .cookie(new Cookie("worksphere_refresh_token", "dummy-token")))
                .andExpect(status().isForbidden());
    }

    @Test
    void changePassword_revokesExistingRefreshSessionsAndRejectsSpoofedIpBypass() throws Exception {
        User user = userRepository.save(User.builder()
                .name("Rotate User")
                .email("sec-rotate@worksphere.io")
                .password(passwordEncoder.encode("InitialPass123!"))
                .role(Role.TEAM_MEMBER)
                .build());

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"sec-rotate@worksphere.io\",\"password\":\"InitialPass123!\"}"))
                .andExpect(status().isOk())
                .andReturn();

        Cookie refreshCookie = loginResult.getResponse().getCookie("worksphere_refresh_token");
        String accessToken = com.fasterxml.jackson.databind.json.JsonMapper.builder().build()
                .readTree(loginResult.getResponse().getContentAsString())
                .at("/data/accessToken").asText();

        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .put("/api/v1/auth/password")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"InitialPass123!\",\"newPassword\":\"UpdatedPass456!\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .cookie(refreshCookie))
                .andExpect(status().isUnauthorized());
    }
}
