package com.worksphere.task.repository;

import com.worksphere.task.entity.TaskLabel;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaskLabelRepository extends JpaRepository<TaskLabel, TaskLabel.TaskLabelId> {

    @Query("SELECT tl FROM TaskLabel tl JOIN FETCH tl.label WHERE tl.taskId IN :taskIds")
    List<TaskLabel> findAllByTaskIdsWithLabel(@Param("taskIds") Collection<UUID> taskIds);

    @Query("SELECT tl FROM TaskLabel tl JOIN FETCH tl.label WHERE tl.taskId = :taskId")
    List<TaskLabel> findAllByTaskIdWithLabel(@Param("taskId") UUID taskId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM TaskLabel tl WHERE tl.taskId = :taskId")
    void deleteAllByTaskId(@Param("taskId") UUID taskId);
}
