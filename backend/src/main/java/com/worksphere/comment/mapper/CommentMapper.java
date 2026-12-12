package com.worksphere.comment.mapper;

import com.worksphere.comment.dto.CommentResponse;
import com.worksphere.comment.dto.ReactionSummaryDto;
import com.worksphere.comment.entity.Comment;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class CommentMapper {

    public CommentResponse toResponse(Comment comment) {
        return toResponse(comment, null, null, List.of());
    }

    public CommentResponse toResponse(Comment comment,
                                      String parentAuthorName,
                                      String parentContentPreview,
                                      List<ReactionSummaryDto> reactions) {
        return new CommentResponse(
                comment.getId(),
                comment.getTask().getId(),
                comment.getAuthor().getId(),
                comment.getAuthor().getName(),
                comment.getAuthor().getAvatarUrl(),
                comment.getContent(),
                comment.getParentCommentId(),
                parentAuthorName,
                parentContentPreview,
                reactions != null ? reactions : List.of(),
                comment.getCreatedAt(),
                comment.getUpdatedAt()
        );
    }
}
