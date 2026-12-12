package com.worksphere.comment.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record CommentResponse(
        UUID id,
        UUID taskId,
        UUID authorId,
        String authorName,
        String authorAvatarUrl,
        String content,
        UUID parentCommentId,
        String parentAuthorName,
        String parentContentPreview,
        List<ReactionSummaryDto> reactions,
        Instant createdAt,
        Instant updatedAt
) {
}
