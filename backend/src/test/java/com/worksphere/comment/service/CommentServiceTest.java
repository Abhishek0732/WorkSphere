package com.worksphere.comment.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.worksphere.comment.dto.CommentRequest;
import com.worksphere.comment.dto.CommentResponse;
import com.worksphere.comment.entity.Comment;
import com.worksphere.comment.mapper.CommentMapper;
import com.worksphere.comment.repository.CommentRepository;
import com.worksphere.notification.service.NotificationService;
import com.worksphere.project.entity.Project;
import com.worksphere.task.entity.Task;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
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
class CommentServiceTest {

    @Mock
    private CommentRepository commentRepository;
    @Mock
    private TaskRepository taskRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private WorkspaceMemberRepository workspaceMemberRepository;
    @Mock
    private WorkspaceAccessService workspaceAccessService;
    @Mock
    private NotificationService notificationService;

    private CommentService commentService;

    private User author;
    private User priya;
    private User rohan;
    private Workspace workspace;
    private Task task;

    @BeforeEach
    void setUp() {
        commentService = new CommentService(
                commentRepository,
                taskRepository,
                userRepository,
                workspaceMemberRepository,
                workspaceAccessService,
                notificationService,
                new CommentMapper()
        );

        UUID workspaceId = UUID.randomUUID();
        author = User.builder().id(UUID.randomUUID()).name("Abhishek").email("abhishek@worksphere.io").build();
        priya = User.builder().id(UUID.randomUUID()).name("Priya Sharma").email("priya@worksphere.io").build();
        rohan = User.builder().id(UUID.randomUUID()).name("Rohan Mehta").email("rohan@worksphere.io").build();

        workspace = Workspace.builder().id(workspaceId).name("UnoPIM").owner(author).build();
        Project project = Project.builder().id(UUID.randomUUID()).name("Core API").workspace(workspace).build();
        task = Task.builder().id(UUID.randomUUID()).project(project).createdBy(author).title("Fix OAuth Flow").build();
    }

    @Test
    void addComment_notifiesMentionedWorkspaceMembersOnceAndSkipsSelf() {
        when(taskRepository.findByIdWithDetails(task.getId())).thenReturn(Optional.of(task));
        when(userRepository.findById(author.getId())).thenReturn(Optional.of(author));
        when(workspaceMemberRepository.findAllByWorkspaceIdWithUser(workspace.getId())).thenReturn(List.of(
                WorkspaceMember.builder().workspace(workspace).user(author).role(Role.WORKSPACE_ADMIN).build(),
                WorkspaceMember.builder().workspace(workspace).user(priya).role(Role.PROJECT_MANAGER).build(),
                WorkspaceMember.builder().workspace(workspace).user(rohan).role(Role.TEAM_MEMBER).build()
        ));
        when(commentRepository.save(any(Comment.class))).thenAnswer(inv -> {
            Comment c = inv.getArgument(0);
            c.setId(UUID.randomUUID());
            c.setCreatedAt(Instant.now());
            return c;
        });

        CommentResponse response = commentService.addComment(
                task.getId(),
                new CommentRequest("Hey @Priya Sharma and @priya sharma and @Abhishek please review\n![img](data:image/png;base64,ABC@Rohan Mehta)"),
                author.getId()
        );

        assertThat(response.authorName()).isEqualTo("Abhishek");

        // Priya mentioned twice -> notified exactly once
        verify(notificationService, times(1)).sendNotification(
                eq(priya),
                eq("Abhishek mentioned you in \"Fix OAuth Flow\""),
                any(),
                eq("COMMENT_MENTION"),
                eq(task.getId())
        );
        // Self-mention ignored, and text inside markdown image data URI ignored
        verify(notificationService, never()).sendNotification(eq(author), any(), any(), any(), any());
        verify(notificationService, never()).sendNotification(eq(rohan), any(), any(), any(), any());
    }

    @Test
    void addComment_notifiesAssigneeWhenNotMentionedAndSkipsSelfComment() {
        task.setAssignee(rohan);

        when(taskRepository.findByIdWithDetails(task.getId())).thenReturn(Optional.of(task));
        when(userRepository.findById(author.getId())).thenReturn(Optional.of(author));
        when(commentRepository.save(any(Comment.class))).thenAnswer(inv -> {
            Comment c = inv.getArgument(0);
            c.setId(UUID.randomUUID());
            c.setCreatedAt(Instant.now());
            return c;
        });

        commentService.addComment(
                task.getId(),
                new CommentRequest("Please update the status before standup."),
                author.getId()
        );

        verify(notificationService, times(1)).sendNotification(
                eq(rohan),
                eq("Abhishek commented on \"Fix OAuth Flow\""),
                eq("Please update the status before standup."),
                eq("TASK_COMMENT"),
                eq(task.getId())
        );

        // Assignee commenting on their own task should not notify themselves
        when(userRepository.findById(rohan.getId())).thenReturn(Optional.of(rohan));
        commentService.addComment(
                task.getId(),
                new CommentRequest("Working on it now."),
                rohan.getId()
        );

        verify(notificationService, times(1)).sendNotification(eq(rohan), any(), any(), any(), any());
    }

    @Test
    void addComment_doesNotDuplicateWhenAssigneeIsExplicitlyMentioned() {
        task.setAssignee(priya);

        when(taskRepository.findByIdWithDetails(task.getId())).thenReturn(Optional.of(task));
        when(userRepository.findById(author.getId())).thenReturn(Optional.of(author));
        when(workspaceMemberRepository.findAllByWorkspaceIdWithUser(workspace.getId())).thenReturn(List.of(
                WorkspaceMember.builder().workspace(workspace).user(author).role(Role.WORKSPACE_ADMIN).build(),
                WorkspaceMember.builder().workspace(workspace).user(priya).role(Role.PROJECT_MANAGER).build()
        ));
        when(commentRepository.save(any(Comment.class))).thenAnswer(inv -> {
            Comment c = inv.getArgument(0);
            c.setId(UUID.randomUUID());
            c.setCreatedAt(Instant.now());
            return c;
        });

        commentService.addComment(
                task.getId(),
                new CommentRequest("Hey @Priya Sharma please check this bug"),
                author.getId()
        );

        // Only COMMENT_MENTION is sent; no duplicate TASK_COMMENT notification
        verify(notificationService, times(1)).sendNotification(
                eq(priya),
                eq("Abhishek mentioned you in \"Fix OAuth Flow\""),
                eq("Hey @Priya Sharma please check this bug"),
                eq("COMMENT_MENTION"),
                eq(task.getId())
        );
        verify(notificationService, never()).sendNotification(eq(priya), any(), any(), eq("TASK_COMMENT"), any());
    }
}
