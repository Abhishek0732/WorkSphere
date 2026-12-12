package com.worksphere.task.repository;

import com.worksphere.task.entity.TaskWatcher;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaskWatcherRepository extends JpaRepository<TaskWatcher, TaskWatcher.TaskWatcherId> {

    boolean existsByTaskIdAndUserId(UUID taskId, UUID userId);

    void deleteByTaskIdAndUserId(UUID taskId, UUID userId);

    @Query("SELECT tw FROM TaskWatcher tw JOIN FETCH tw.user WHERE tw.taskId = :taskId")
    List<TaskWatcher> findAllByTaskIdWithUser(@Param("taskId") UUID taskId);

    @Query("SELECT tw.taskId, tw.userId FROM TaskWatcher tw WHERE tw.taskId IN :taskIds")
    List<Object[]> findWatcherUserIdsByTaskIds(@Param("taskIds") Collection<UUID> taskIds);
}
