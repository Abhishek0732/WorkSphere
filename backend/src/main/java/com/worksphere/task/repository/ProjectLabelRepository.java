package com.worksphere.task.repository;

import com.worksphere.task.entity.ProjectLabel;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectLabelRepository extends JpaRepository<ProjectLabel, UUID> {

    List<ProjectLabel> findAllByProjectIdOrderByNameAsc(UUID projectId);

    boolean existsByProjectIdAndNameIgnoreCase(UUID projectId, String name);

    @Query("SELECT l FROM ProjectLabel l JOIN FETCH l.project p JOIN FETCH p.workspace WHERE l.id = :id")
    Optional<ProjectLabel> findByIdWithProject(@Param("id") UUID id);
}
