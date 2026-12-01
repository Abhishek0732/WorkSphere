package com.worksphere.comment.service;

import com.worksphere.comment.dto.CommentRequest;
import com.worksphere.comment.dto.CommentResponse;
import com.worksphere.comment.entity.Comment;
import com.worksphere.comment.mapper.CommentMapper;
import com.worksphere.comment.repository.CommentRepository;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.notification.service.NotificationService;
import com.worksphere.task.entity.Task;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CommentService {

    private static final Pattern MARKDOWN_IMAGE_PATTERN = Pattern.compile("!\\[[^\\]]*\\]\\([^)]*\\)");

    private final CommentRepository commentRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final WorkspaceAccessService workspaceAccessService;
    private final NotificationService notificationService;
    private final CommentMapper commentMapper;

    @Transactional
    public CommentResponse addComment(UUID taskId, CommentRequest request, UUID currentUserId) {
        Task task = taskRepository.findByIdWithDetails(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        workspaceAccessService.requireMembership(task.getProject().getWorkspace().getId(), currentUserId);

        User author = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        String content = request.content().trim();
        Comment comment = Comment.builder()
                .task(task)
                .author(author)
                .content(content)
                .build();

        Comment saved = commentRepository.save(comment);
        Set<UUID> notifiedIds = notifyMentionedMembers(task, author, content, Set.of());
        notifyAssigneeOnComment(task, author, content, notifiedIds);
        return commentMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public PagedResponse<CommentResponse> listTaskComments(UUID taskId, UUID currentUserId, Pageable pageable) {
        Task task = taskRepository.findByIdWithDetails(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        workspaceAccessService.requireMembership(task.getProject().getWorkspace().getId(), currentUserId);

        Page<CommentResponse> page = commentRepository.findAllByTaskIdWithAuthor(taskId, pageable)
                .map(commentMapper::toResponse);
        return PagedResponse.from(page);
    }

    @Transactional
    public CommentResponse updateComment(UUID commentId, CommentRequest request, UUID currentUserId) {
        Comment comment = commentRepository.findByIdWithDetails(commentId)
                .orElseThrow(() -> new ResourceNotFoundException("Comment not found"));

        if (!comment.getAuthor().getId().equals(currentUserId)) {
            throw new ForbiddenException("You can only edit your own comments");
        }

        String previousContent = comment.getContent();
        String newContent = request.content().trim();
        comment.setContent(newContent);
        Comment saved = commentRepository.save(comment);

        Task task = comment.getTask();
        List<WorkspaceMember> members = workspaceMemberRepository.findAllByWorkspaceIdWithUser(
                task.getProject().getWorkspace().getId());
        Set<UUID> previouslyMentioned = findMentionedUserIds(members, previousContent);
        notifyMentionedMembers(task, comment.getAuthor(), newContent, previouslyMentioned);

        return commentMapper.toResponse(saved);
    }

    @Transactional
    public void deleteComment(UUID commentId, UUID currentUserId) {
        Comment comment = commentRepository.findByIdWithDetails(commentId)
                .orElseThrow(() -> new ResourceNotFoundException("Comment not found"));

        UUID workspaceId = comment.getTask().getProject().getWorkspace().getId();
        WorkspaceMember member = workspaceAccessService.requireMembership(workspaceId, currentUserId);

        boolean isAuthor = comment.getAuthor().getId().equals(currentUserId);
        boolean isWsAdmin = member.getRole() == Role.WORKSPACE_ADMIN;

        if (!isAuthor && !isWsAdmin) {
            throw new ForbiddenException("You do not have permission to delete this comment");
        }

        commentRepository.delete(comment);
    }

    private Set<UUID> notifyMentionedMembers(Task task, User author, String content, Set<UUID> alreadyNotifiedUserIds) {
        Set<UUID> notifiedIds = new HashSet<>(alreadyNotifiedUserIds);
        notifiedIds.add(author.getId());

        String plainText = stripImages(content);
        if (!plainText.contains("@")) {
            return notifiedIds;
        }

        UUID workspaceId = task.getProject().getWorkspace().getId();
        List<WorkspaceMember> members = workspaceMemberRepository.findAllByWorkspaceIdWithUser(workspaceId);
        String preview = buildNotificationPreview(plainText);

        for (WorkspaceMember member : members) {
            User target = member.getUser();
            if (notifiedIds.contains(target.getId())) {
                continue;
            }
            if (isUserMentioned(plainText, target)) {
                notificationService.sendNotification(
                        target,
                        author.getName() + " mentioned you in \"" + task.getTitle() + "\"",
                        preview,
                        "COMMENT_MENTION",
                        task.getId()
                );
                notifiedIds.add(target.getId());
            }
        }
        return notifiedIds;
    }

    private void notifyAssigneeOnComment(Task task, User author, String content, Set<UUID> alreadyNotifiedUserIds) {
        User assignee = task.getAssignee();
        if (assignee == null || alreadyNotifiedUserIds.contains(assignee.getId())) {
            return;
        }

        String preview = buildNotificationPreview(stripImages(content));
        notificationService.sendNotification(
                assignee,
                author.getName() + " commented on \"" + task.getTitle() + "\"",
                preview,
                "TASK_COMMENT",
                task.getId()
        );
    }

    private Set<UUID> findMentionedUserIds(List<WorkspaceMember> members, String content) {
        String plainText = stripImages(content);
        Set<UUID> ids = new HashSet<>();
        if (!plainText.contains("@")) {
            return ids;
        }
        for (WorkspaceMember member : members) {
            if (isUserMentioned(plainText, member.getUser())) {
                ids.add(member.getUser().getId());
            }
        }
        return ids;
    }

    private boolean isUserMentioned(String plainText, User user) {
        if (user.getName() != null && !user.getName().isBlank()) {
            Pattern namePattern = Pattern.compile(
                    "(?<![\\w])@" + Pattern.quote(user.getName().trim()) + "(?![\\w])",
                    Pattern.CASE_INSENSITIVE
            );
            if (namePattern.matcher(plainText).find()) {
                return true;
            }
        }
        if (user.getEmail() != null && !user.getEmail().isBlank()) {
            Pattern emailPattern = Pattern.compile(
                    "(?<![\\w])@" + Pattern.quote(user.getEmail().trim()) + "(?![\\w])",
                    Pattern.CASE_INSENSITIVE
            );
            return emailPattern.matcher(plainText).find();
        }
        return false;
    }

    private String stripImages(String content) {
        if (content == null) {
            return "";
        }
        return MARKDOWN_IMAGE_PATTERN.matcher(content).replaceAll("[image]").trim();
    }

    private String buildNotificationPreview(String plainText) {
        String collapsed = plainText.replaceAll("\\s+", " ").trim();
        if (collapsed.length() <= 180) {
            return collapsed;
        }
        return collapsed.substring(0, 177) + "...";
    }
}
