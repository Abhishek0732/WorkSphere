package com.worksphere.comment.service;

import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.comment.dto.CommentRequest;
import com.worksphere.comment.dto.CommentResponse;
import com.worksphere.comment.dto.ReactionSummaryDto;
import com.worksphere.comment.entity.Comment;
import com.worksphere.comment.entity.CommentReaction;
import com.worksphere.comment.mapper.CommentMapper;
import com.worksphere.comment.repository.CommentReactionRepository;
import com.worksphere.comment.repository.CommentRepository;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.notification.service.NotificationService;
import com.worksphere.project.service.ProjectWriteAccessService;
import com.worksphere.realtime.service.RealtimeEventService;
import com.worksphere.task.entity.Task;
import com.worksphere.task.entity.TaskWatcher;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.task.repository.TaskWatcherRepository;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CommentService {

    private static final Pattern MARKDOWN_IMAGE_PATTERN = Pattern.compile("!\\[[^\\]]*\\]\\(([^)]*)\\)");
    private static final Pattern SAFE_DATA_IMAGE_PATTERN =
            Pattern.compile("^data:image/(png|jpeg|jpg|webp|gif);base64,.+$", Pattern.CASE_INSENSITIVE);

    private final CommentRepository commentRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final WorkspaceAccessService workspaceAccessService;
    private final NotificationService notificationService;
    private final CommentMapper commentMapper;

    @Autowired(required = false)
    private CommentReactionRepository reactionRepository;
    @Autowired(required = false)
    private TaskWatcherRepository watcherRepository;
    @Autowired(required = false)
    private ActivityLogService activityLogService;
    @Autowired(required = false)
    private RealtimeEventService realtimeEventService;
    @Autowired(required = false)
    private ProjectWriteAccessService projectWriteAccessService;

    @Transactional
    public CommentResponse addComment(UUID taskId, CommentRequest request, UUID currentUserId) {
        Task task = taskRepository.findByIdWithDetails(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        requireCommentWriteAccess(task.getProject().getId(), task.getProject().getWorkspace().getId(), currentUserId);

        User author = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        UUID parentCommentId = request.parentCommentId();
        if (parentCommentId != null) {
            Comment parent = commentRepository.findByIdWithDetails(parentCommentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Parent comment not found"));
            if (!parent.getTask().getId().equals(taskId)) {
                throw new BadRequestException("Parent comment does not belong to this task");
            }
        }

        String content = request.content().trim();
        validateSafeMarkdownImages(content);
        Comment comment = Comment.builder()
                .task(task)
                .author(author)
                .content(content)
                .parentCommentId(parentCommentId)
                .build();

        Comment saved = commentRepository.save(comment);
        Set<UUID> notifiedIds = notifyMentionedMembers(task, author, content, Set.of());
        notifyAssigneeAndWatchersOnComment(task, author, content, notifiedIds);

        if (activityLogService != null) {
            activityLogService.record(task.getProject().getWorkspace(), author, "ADDED_COMMENT",
                    "TASK", taskId, "Commented: " + buildNotificationPreview(stripImages(content)));
        }
        if (realtimeEventService != null) {
            realtimeEventService.sendToWorkspaceMembers(task.getProject().getWorkspace().getId(),
                    "board_updated", Map.of("type", "COMMENT_ADDED", "projectId", task.getProject().getId(), "taskId", taskId));
        }

        return enrichSingle(saved, currentUserId);
    }

    @Transactional(readOnly = true)
    public PagedResponse<CommentResponse> listTaskComments(UUID taskId, UUID currentUserId, Pageable pageable) {
        Task task = taskRepository.findByIdWithDetails(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Task not found"));
        workspaceAccessService.requireMembership(task.getProject().getWorkspace().getId(), currentUserId);

        Page<Comment> entityPage = commentRepository.findAllByTaskIdWithAuthor(taskId, pageable);
        if (entityPage.isEmpty()) {
            return PagedResponse.from(entityPage.map(commentMapper::toResponse));
        }

        List<CommentResponse> enriched = enrichComments(entityPage.getContent(), currentUserId);
        return new PagedResponse<>(
                enriched,
                entityPage.getNumber(),
                entityPage.getSize(),
                entityPage.getTotalElements(),
                entityPage.getTotalPages(),
                entityPage.isLast()
        );
    }

    @Transactional
    public CommentResponse updateComment(UUID commentId, CommentRequest request, UUID currentUserId) {
        Comment comment = commentRepository.findByIdWithDetails(commentId)
                .orElseThrow(() -> new ResourceNotFoundException("Comment not found"));

        Task commentTask = comment.getTask();
        requireCommentWriteAccess(commentTask.getProject().getId(), commentTask.getProject().getWorkspace().getId(), currentUserId);
        if (!comment.getAuthor().getId().equals(currentUserId)) {
            throw new ForbiddenException("You can only edit your own comments");
        }

        String previousContent = comment.getContent();
        String newContent = request.content().trim();
        validateSafeMarkdownImages(newContent);
        comment.setContent(newContent);
        Comment saved = commentRepository.save(comment);

        Task task = comment.getTask();
        List<WorkspaceMember> members = workspaceMemberRepository.findAllByWorkspaceIdWithUser(
                task.getProject().getWorkspace().getId());
        Set<UUID> previouslyMentioned = findMentionedUserIds(members, previousContent);
        notifyMentionedMembers(task, comment.getAuthor(), newContent, previouslyMentioned);

        return enrichSingle(saved, currentUserId);
    }

    @Transactional
    public void deleteComment(UUID commentId, UUID currentUserId) {
        Comment comment = commentRepository.findByIdWithDetails(commentId)
                .orElseThrow(() -> new ResourceNotFoundException("Comment not found"));

        UUID workspaceId = comment.getTask().getProject().getWorkspace().getId();
        WorkspaceMember member = requireCommentWriteAccess(comment.getTask().getProject().getId(), workspaceId, currentUserId);

        boolean isAuthor = comment.getAuthor().getId().equals(currentUserId);
        boolean isWsAdmin = member.getRole() == Role.WORKSPACE_ADMIN;

        if (!isAuthor && !isWsAdmin) {
            throw new ForbiddenException("You do not have permission to delete this comment");
        }

        commentRepository.delete(comment);
    }

    @Transactional
    public List<ReactionSummaryDto> toggleReaction(UUID commentId, String emoji, UUID currentUserId) {
        Comment comment = commentRepository.findByIdWithDetails(commentId)
                .orElseThrow(() -> new ResourceNotFoundException("Comment not found"));
        requireCommentWriteAccess(
                comment.getTask().getProject().getId(),
                comment.getTask().getProject().getWorkspace().getId(),
                currentUserId
        );

        String trimmedEmoji = emoji.trim();
        if (reactionRepository != null) {
            var existing = reactionRepository.findByCommentIdAndUserIdAndEmoji(commentId, currentUserId, trimmedEmoji);
            if (existing.isPresent()) {
                reactionRepository.delete(existing.get());
            } else {
                reactionRepository.save(CommentReaction.builder()
                        .commentId(commentId)
                        .userId(currentUserId)
                        .emoji(trimmedEmoji)
                        .build());
            }
            return summarizeReactions(reactionRepository.findAllByCommentId(commentId), currentUserId);
        }
        return List.of();
    }

    private CommentResponse enrichSingle(Comment comment, UUID currentUserId) {
        return enrichComments(List.of(comment), currentUserId).get(0);
    }

    private List<CommentResponse> enrichComments(List<Comment> comments, UUID currentUserId) {
        Map<UUID, Comment> byId = new HashMap<>();
        List<UUID> missingParentIds = new ArrayList<>();
        for (Comment c : comments) {
            byId.put(c.getId(), c);
        }
        for (Comment c : comments) {
            if (c.getParentCommentId() != null && !byId.containsKey(c.getParentCommentId())) {
                missingParentIds.add(c.getParentCommentId());
            }
        }
        if (!missingParentIds.isEmpty()) {
            for (Comment parent : commentRepository.findAllById(missingParentIds)) {
                byId.put(parent.getId(), parent);
            }
        }

        Map<UUID, List<CommentReaction>> reactionsByComment = new HashMap<>();
        if (reactionRepository != null) {
            List<UUID> commentIds = comments.stream().map(Comment::getId).toList();
            for (CommentReaction r : reactionRepository.findAllByCommentIdIn(commentIds)) {
                reactionsByComment.computeIfAbsent(r.getCommentId(), k -> new ArrayList<>()).add(r);
            }
        }

        List<CommentResponse> responses = new ArrayList<>(comments.size());
        for (Comment c : comments) {
            Comment parent = c.getParentCommentId() != null ? byId.get(c.getParentCommentId()) : null;
            String parentAuthor = parent != null ? parent.getAuthor().getName() : null;
            String parentPreview = parent != null ? buildNotificationPreview(stripImages(parent.getContent())) : null;
            List<ReactionSummaryDto> summaries = summarizeReactions(
                    reactionsByComment.getOrDefault(c.getId(), List.of()), currentUserId);
            responses.add(commentMapper.toResponse(c, parentAuthor, parentPreview, summaries));
        }
        return responses;
    }

    private List<ReactionSummaryDto> summarizeReactions(List<CommentReaction> rows, UUID currentUserId) {
        Map<String, long[]> counts = new LinkedHashMap<>();
        Set<String> reacted = new HashSet<>();
        for (CommentReaction r : rows) {
            counts.computeIfAbsent(r.getEmoji(), k -> new long[]{0L})[0]++;
            if (currentUserId != null && currentUserId.equals(r.getUserId())) {
                reacted.add(r.getEmoji());
            }
        }
        List<ReactionSummaryDto> out = new ArrayList<>(counts.size());
        counts.forEach((emoji, count) -> out.add(new ReactionSummaryDto(emoji, count[0], reacted.contains(emoji))));
        return out;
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

    private void notifyAssigneeAndWatchersOnComment(Task task,
                                                    User author,
                                                    String content,
                                                    Set<UUID> alreadyNotifiedUserIds) {
        Set<UUID> notified = new HashSet<>(alreadyNotifiedUserIds);
        notified.add(author.getId());
        String preview = buildNotificationPreview(stripImages(content));

        User assignee = task.getAssignee();
        if (assignee != null && notified.add(assignee.getId())) {
            notificationService.sendNotification(
                    assignee,
                    author.getName() + " commented on \"" + task.getTitle() + "\"",
                    preview,
                    "TASK_COMMENT",
                    task.getId()
            );
        }

        if (watcherRepository != null) {
            for (TaskWatcher watcher : watcherRepository.findAllByTaskIdWithUser(task.getId())) {
                User watcherUser = watcher.getUser();
                if (watcherUser != null && notified.add(watcherUser.getId())) {
                    notificationService.sendNotification(
                            watcherUser,
                            author.getName() + " commented on watched task \"" + task.getTitle() + "\"",
                            preview,
                            "TASK_WATCHER",
                            task.getId()
                    );
                }
            }
        }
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

    private WorkspaceMember requireCommentWriteAccess(UUID projectId, UUID workspaceId, UUID currentUserId) {
        if (projectWriteAccessService != null) {
            return projectWriteAccessService.requireWriteAccess(projectId, workspaceId, currentUserId);
        }
        return workspaceAccessService.requireMembership(workspaceId, currentUserId);
    }

    private void validateSafeMarkdownImages(String content) {
        if (content == null || !content.contains("![")) {
            return;
        }
        Matcher matcher = MARKDOWN_IMAGE_PATTERN.matcher(content);
        while (matcher.find()) {
            String url = matcher.group(1) != null ? matcher.group(1).trim() : "";
            if (url.isEmpty()) {
                continue;
            }
            if (url.toLowerCase(Locale.ROOT).startsWith("data:")) {
                if (!SAFE_DATA_IMAGE_PATTERN.matcher(url).matches()) {
                    throw new BadRequestException("Only raster PNG, JPEG, WebP, or GIF images are allowed");
                }
            } else if (!url.startsWith("https://") && !url.startsWith("http://")) {
                throw new BadRequestException("Comment image URLs must use HTTP(S) or safe raster image data");
            }
        }
    }
}
