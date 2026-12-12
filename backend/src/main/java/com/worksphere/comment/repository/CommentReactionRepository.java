package com.worksphere.comment.repository;

import com.worksphere.comment.entity.CommentReaction;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CommentReactionRepository extends JpaRepository<CommentReaction, UUID> {

    List<CommentReaction> findAllByCommentId(UUID commentId);

    List<CommentReaction> findAllByCommentIdIn(Collection<UUID> commentIds);

    Optional<CommentReaction> findByCommentIdAndUserIdAndEmoji(UUID commentId, UUID userId, String emoji);
}
