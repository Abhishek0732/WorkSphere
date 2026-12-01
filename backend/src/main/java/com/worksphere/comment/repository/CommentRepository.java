package com.worksphere.comment.repository;

import com.worksphere.comment.entity.Comment;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CommentRepository extends JpaRepository<Comment, UUID> {

    @Query("SELECT c FROM Comment c "
            + "JOIN FETCH c.author "
            + "JOIN FETCH c.task t "
            + "JOIN FETCH t.project p "
            + "JOIN FETCH p.workspace w "
            + "WHERE c.id = :id")
    Optional<Comment> findByIdWithDetails(@Param("id") UUID id);

    @Query(
            value = "SELECT c FROM Comment c JOIN FETCH c.author WHERE c.task.id = :taskId",
            countQuery = "SELECT COUNT(c) FROM Comment c WHERE c.task.id = :taskId"
    )
    Page<Comment> findAllByTaskIdWithAuthor(@Param("taskId") UUID taskId, Pageable pageable);
}
