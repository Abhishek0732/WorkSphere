package com.worksphere.task.repository;

import com.worksphere.task.entity.Task;
import com.worksphere.task.enums.TaskPriority;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaskRepository extends JpaRepository<Task, UUID> {

    @Query("SELECT t FROM Task t "
            + "JOIN FETCH t.project p "
            + "JOIN FETCH p.workspace w "
            + "JOIN FETCH t.createdBy cb "
            + "LEFT JOIN FETCH t.stage s "
            + "LEFT JOIN FETCH t.assignee a "
            + "WHERE t.id = :id AND t.deleted = false")
    Optional<Task> findByIdWithDetails(@Param("id") UUID id);

    @Query("SELECT t FROM Task t "
            + "JOIN FETCH t.project p "
            + "JOIN FETCH p.workspace w "
            + "JOIN FETCH t.createdBy cb "
            + "LEFT JOIN FETCH t.stage s "
            + "LEFT JOIN FETCH t.assignee a "
            + "WHERE t.id = :id")
    Optional<Task> findByIdIncludingDeletedWithDetails(@Param("id") UUID id);

    @Query("SELECT t FROM Task t "
            + "JOIN FETCH t.project p "
            + "JOIN FETCH t.createdBy cb "
            + "LEFT JOIN FETCH t.stage s "
            + "LEFT JOIN FETCH t.assignee a "
            + "WHERE t.project.id = :projectId AND t.deleted = true "
            + "ORDER BY t.deletedAt DESC, t.createdAt DESC")
    List<Task> findAllDeletedByProjectId(@Param("projectId") UUID projectId);

    @Query("SELECT t FROM Task t "
            + "WHERE t.project.id = :projectId AND t.stage.id = :stageId AND t.deleted = false "
            + "ORDER BY t.position ASC, t.createdAt ASC")
    List<Task> findActiveByProjectIdAndStageIdOrdered(@Param("projectId") UUID projectId,
                                                      @Param("stageId") UUID stageId);

    @Query("SELECT COALESCE(MAX(t.position), -1) FROM Task t WHERE t.stage.id = :stageId AND t.deleted = false")
    int findMaxPositionByStageId(@Param("stageId") UUID stageId);

    @Query(
            value = "SELECT t FROM Task t "
                    + "JOIN FETCH t.project p "
                    + "JOIN FETCH t.createdBy cb "
                    + "LEFT JOIN FETCH t.stage s "
                    + "LEFT JOIN FETCH t.assignee a "
                    + "WHERE t.project.id = :projectId "
                    + "AND t.deleted = false "
                    + "AND (:status IS NULL OR LOWER(t.status) = LOWER(:status)) "
                    + "AND (:priority IS NULL OR t.priority = :priority)",
            countQuery = "SELECT COUNT(t) FROM Task t "
                    + "WHERE t.project.id = :projectId "
                    + "AND t.deleted = false "
                    + "AND (:status IS NULL OR LOWER(t.status) = LOWER(:status)) "
                    + "AND (:priority IS NULL OR t.priority = :priority)"
    )
    Page<Task> findAllByProjectIdAndFilters(@Param("projectId") UUID projectId,
                                            @Param("status") String status,
                                            @Param("priority") TaskPriority priority,
                                            Pageable pageable);

    @Query(
            value = "SELECT t FROM Task t "
                    + "JOIN FETCH t.project p "
                    + "JOIN FETCH t.createdBy cb "
                    + "LEFT JOIN FETCH t.stage s "
                    + "LEFT JOIN FETCH t.assignee a "
                    + "WHERE t.assignee.id = :userId "
                    + "AND t.deleted = false "
                    + "AND p.deleted = false "
                    + "AND (:status IS NULL OR LOWER(t.status) = LOWER(:status)) "
                    + "AND (:priority IS NULL OR t.priority = :priority) "
                    + "AND (:search IS NULL OR LOWER(t.title) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(t.taskKey, '')) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(t.description, '')) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')))",
            countQuery = "SELECT COUNT(t) FROM Task t "
                    + "JOIN t.project p "
                    + "WHERE t.assignee.id = :userId "
                    + "AND t.deleted = false "
                    + "AND p.deleted = false "
                    + "AND (:status IS NULL OR LOWER(t.status) = LOWER(:status)) "
                    + "AND (:priority IS NULL OR t.priority = :priority) "
                    + "AND (:search IS NULL OR LOWER(t.title) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(t.taskKey, '')) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(t.description, '')) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')))"
    )
    Page<Task> findAllByAssigneeIdAndFilters(@Param("userId") UUID userId,
                                             @Param("status") String status,
                                             @Param("priority") TaskPriority priority,
                                             @Param("search") String search,
                                             Pageable pageable);

    @Query("SELECT CASE WHEN COUNT(t) > 0 THEN true ELSE false END FROM Task t WHERE t.stage.id = :stageId AND t.deleted = false")
    boolean existsByStageId(@Param("stageId") UUID stageId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Task t SET t.status = :newStatus WHERE t.stage.id = :stageId")
    int updateStatusForStage(@Param("stageId") UUID stageId, @Param("newStatus") String newStatus);

    @Query("SELECT COUNT(t) FROM Task t WHERE t.project.workspace.id = :workspaceId AND t.deleted = false")
    long countByWorkspaceId(@Param("workspaceId") UUID workspaceId);

    @Query("SELECT t.status, COUNT(t) FROM Task t WHERE t.project.workspace.id = :workspaceId AND t.deleted = false GROUP BY t.status")
    List<Object[]> countTasksByStatusForWorkspace(@Param("workspaceId") UUID workspaceId);

    @Query("SELECT COUNT(t) FROM Task t LEFT JOIN t.stage s WHERE t.project.workspace.id = :workspaceId "
            + "AND t.deleted = false "
            + "AND ((s IS NOT NULL AND s.done = true) OR UPPER(t.status) = 'DONE')")
    long countCompletedForWorkspace(@Param("workspaceId") UUID workspaceId);

    @Query("SELECT COUNT(t) FROM Task t LEFT JOIN t.stage s WHERE t.project.workspace.id = :workspaceId "
            + "AND t.deleted = false "
            + "AND (s IS NULL OR s.done = false) "
            + "AND UPPER(t.status) NOT IN ('DONE', 'CANCELLED') "
            + "AND t.dueDate < :now")
    long countOverdueForWorkspace(@Param("workspaceId") UUID workspaceId, @Param("now") Instant now);

    @Query("SELECT COUNT(t) FROM Task t WHERE t.project.id = :projectId AND t.deleted = false")
    long countByProjectId(@Param("projectId") UUID projectId);

    @Query("SELECT t.status, COUNT(t) FROM Task t WHERE t.project.id = :projectId AND t.deleted = false GROUP BY t.status")
    List<Object[]> countTasksByStatusForProject(@Param("projectId") UUID projectId);

    @Query("SELECT t.priority, COUNT(t) FROM Task t WHERE t.project.id = :projectId AND t.deleted = false GROUP BY t.priority")
    List<Object[]> countTasksByPriorityForProject(@Param("projectId") UUID projectId);

    @Query("SELECT COUNT(t) FROM Task t LEFT JOIN t.stage s WHERE t.project.id = :projectId "
            + "AND t.deleted = false "
            + "AND ((s IS NOT NULL AND s.done = true) OR UPPER(t.status) = 'DONE')")
    long countCompletedForProject(@Param("projectId") UUID projectId);

    @Query("SELECT COUNT(t) FROM Task t LEFT JOIN t.stage s WHERE t.project.id = :projectId "
            + "AND t.deleted = false "
            + "AND (s IS NULL OR s.done = false) "
            + "AND UPPER(t.status) NOT IN ('DONE', 'CANCELLED') "
            + "AND t.dueDate < :now")
    long countOverdueForProject(@Param("projectId") UUID projectId, @Param("now") Instant now);

    @Query(
            value = "SELECT t FROM Task t "
                    + "JOIN FETCH t.project p "
                    + "JOIN FETCH p.workspace w "
                    + "JOIN FETCH t.createdBy cb "
                    + "LEFT JOIN FETCH t.stage s "
                    + "LEFT JOIN FETCH t.assignee a "
                    + "WHERE w.deleted = false AND p.deleted = false AND t.deleted = false "
                    + "AND EXISTS (SELECT 1 FROM WorkspaceMember wm WHERE wm.workspace = w AND wm.user.id = :userId) "
                    + "AND (:workspaceId IS NULL OR w.id = :workspaceId) "
                    + "AND (:projectId IS NULL OR p.id = :projectId) "
                    + "AND (:assigneeId IS NULL OR a.id = :assigneeId) "
                    + "AND (:status IS NULL OR LOWER(t.status) = LOWER(:status)) "
                    + "AND (:priority IS NULL OR t.priority = :priority) "
                    + "AND (:overdueCutoff IS NULL OR ((s IS NULL OR s.done = false) "
                    + "     AND UPPER(t.status) NOT IN ('DONE', 'CANCELLED') "
                    + "     AND t.dueDate IS NOT NULL AND t.dueDate < :overdueCutoff)) "
                    + "AND (:search IS NULL OR LOWER(t.title) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(t.taskKey, '')) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(t.description, '')) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')))",
            countQuery = "SELECT COUNT(t) FROM Task t "
                    + "JOIN t.project p "
                    + "JOIN p.workspace w "
                    + "LEFT JOIN t.stage s "
                    + "LEFT JOIN t.assignee a "
                    + "WHERE w.deleted = false AND p.deleted = false AND t.deleted = false "
                    + "AND EXISTS (SELECT 1 FROM WorkspaceMember wm WHERE wm.workspace = w AND wm.user.id = :userId) "
                    + "AND (:workspaceId IS NULL OR w.id = :workspaceId) "
                    + "AND (:projectId IS NULL OR p.id = :projectId) "
                    + "AND (:assigneeId IS NULL OR a.id = :assigneeId) "
                    + "AND (:status IS NULL OR LOWER(t.status) = LOWER(:status)) "
                    + "AND (:priority IS NULL OR t.priority = :priority) "
                    + "AND (:overdueCutoff IS NULL OR ((s IS NULL OR s.done = false) "
                    + "     AND UPPER(t.status) NOT IN ('DONE', 'CANCELLED') "
                    + "     AND t.dueDate IS NOT NULL AND t.dueDate < :overdueCutoff)) "
                    + "AND (:search IS NULL OR LOWER(t.title) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(t.taskKey, '')) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(t.description, '')) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')))"
    )
    Page<Task> findAllAccessibleByUserWithFilters(@Param("userId") UUID userId,
                                                  @Param("workspaceId") UUID workspaceId,
                                                  @Param("projectId") UUID projectId,
                                                  @Param("assigneeId") UUID assigneeId,
                                                  @Param("status") String status,
                                                  @Param("priority") TaskPriority priority,
                                                  @Param("overdueCutoff") Instant overdueCutoff,
                                                  @Param("search") String search,
                                                  Pageable pageable);

    @Query("SELECT COALESCE(a.name, 'Unassigned'), COUNT(t) FROM Task t LEFT JOIN t.assignee a "
            + "WHERE t.project.id = :projectId AND t.deleted = false GROUP BY a.name")
    List<Object[]> countTasksByAssigneeForProject(@Param("projectId") UUID projectId);

    @Query("SELECT t FROM Task t JOIN FETCH t.project p JOIN FETCH p.workspace w LEFT JOIN FETCH t.stage s LEFT JOIN FETCH t.assignee a "
            + "WHERE w.deleted = false AND p.deleted = false AND t.deleted = false AND t.dueReminderSent = false "
            + "AND t.dueDate IS NOT NULL AND t.dueDate <= :cutoff "
            + "AND (s IS NULL OR s.done = false) AND UPPER(t.status) NOT IN ('DONE', 'CANCELLED')")
    List<Task> findTasksNeedingDueReminder(@Param("cutoff") Instant cutoff);
}
