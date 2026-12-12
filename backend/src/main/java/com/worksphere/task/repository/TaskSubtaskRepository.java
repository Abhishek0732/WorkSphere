package com.worksphere.task.repository;

import com.worksphere.task.entity.TaskSubtask;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaskSubtaskRepository extends JpaRepository<TaskSubtask, UUID> {

    List<TaskSubtask> findAllByTaskIdOrderByPositionAscCreatedAtAsc(UUID taskId);

    @Query("SELECT COALESCE(MAX(s.position), -1) FROM TaskSubtask s WHERE s.task.id = :taskId")
    int findMaxPositionByTaskId(@Param("taskId") UUID taskId);

    @Query("SELECT s FROM TaskSubtask s JOIN FETCH s.task t JOIN FETCH t.project p JOIN FETCH p.workspace WHERE s.id = :id")
    Optional<TaskSubtask> findByIdWithTask(@Param("id") UUID id);

    @Query("SELECT s.task.id, COUNT(s), COALESCE(SUM(CASE WHEN s.completed = true THEN 1L ELSE 0L END), 0L) "
            + "FROM TaskSubtask s WHERE s.task.id IN :taskIds GROUP BY s.task.id")
    List<Object[]> countByTaskIds(@Param("taskIds") Collection<UUID> taskIds);
}
