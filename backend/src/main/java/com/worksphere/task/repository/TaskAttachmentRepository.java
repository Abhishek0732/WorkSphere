package com.worksphere.task.repository;

import com.worksphere.task.entity.TaskAttachment;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaskAttachmentRepository extends JpaRepository<TaskAttachment, UUID> {

    @Query("SELECT a FROM TaskAttachment a JOIN FETCH a.uploadedBy WHERE a.task.id = :taskId ORDER BY a.createdAt DESC")
    List<TaskAttachment> findAllByTaskIdWithUploader(@Param("taskId") UUID taskId);

    @Query("SELECT a FROM TaskAttachment a JOIN FETCH a.uploadedBy JOIN FETCH a.task t JOIN FETCH t.project p JOIN FETCH p.workspace WHERE a.id = :id")
    Optional<TaskAttachment> findByIdWithDetails(@Param("id") UUID id);

    @Query("SELECT a.task.id, COUNT(a) FROM TaskAttachment a WHERE a.task.id IN :taskIds GROUP BY a.task.id")
    List<Object[]> countByTaskIds(@Param("taskIds") Collection<UUID> taskIds);
}
