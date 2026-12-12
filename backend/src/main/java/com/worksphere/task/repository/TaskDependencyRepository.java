package com.worksphere.task.repository;

import com.worksphere.task.entity.TaskDependency;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaskDependencyRepository extends JpaRepository<TaskDependency, UUID> {

    boolean existsByTaskIdAndDependsOnTaskId(UUID taskId, UUID dependsOnTaskId);

    void deleteByTaskIdAndDependsOnTaskId(UUID taskId, UUID dependsOnTaskId);

    @Query("SELECT d FROM TaskDependency d "
            + "JOIN FETCH d.dependsOnTask dep "
            + "LEFT JOIN FETCH dep.stage s "
            + "WHERE d.task.id = :taskId AND dep.deleted = false "
            + "ORDER BY dep.createdAt ASC")
    List<TaskDependency> findBlockedByWithTarget(@Param("taskId") UUID taskId);

    @Query("SELECT d FROM TaskDependency d "
            + "JOIN FETCH d.task t "
            + "LEFT JOIN FETCH t.stage s "
            + "WHERE d.dependsOnTask.id = :taskId AND t.deleted = false "
            + "ORDER BY t.createdAt ASC")
    List<TaskDependency> findBlockingWithSource(@Param("taskId") UUID taskId);

    @Query("SELECT d.task.id, COUNT(d) FROM TaskDependency d "
            + "JOIN d.dependsOnTask dep "
            + "LEFT JOIN dep.stage s "
            + "WHERE d.task.id IN :taskIds AND dep.deleted = false "
            + "AND (s IS NULL OR s.done = false) "
            + "AND UPPER(dep.status) NOT IN ('DONE', 'CANCELLED') "
            + "GROUP BY d.task.id")
    List<Object[]> countOpenBlockersByTaskIds(@Param("taskIds") Collection<UUID> taskIds);

    @Query("SELECT d.dependsOnTask.id, COUNT(d) FROM TaskDependency d "
            + "JOIN d.task t "
            + "WHERE d.dependsOnTask.id IN :taskIds AND t.deleted = false "
            + "GROUP BY d.dependsOnTask.id")
    List<Object[]> countBlockingByTaskIds(@Param("taskIds") Collection<UUID> taskIds);

    @Query("SELECT d.dependsOnTask.id FROM TaskDependency d WHERE d.task.id = :taskId")
    List<UUID> findDependencyTargetIds(@Param("taskId") UUID taskId);
}
