package com.worksphere.stage.repository;

import com.worksphere.stage.entity.ProjectStage;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectStageRepository extends JpaRepository<ProjectStage, UUID> {

    List<ProjectStage> findAllByProjectIdOrderByPositionAscCreatedAtAsc(UUID projectId);

    Optional<ProjectStage> findByIdAndProjectId(UUID id, UUID projectId);

    Optional<ProjectStage> findByProjectIdAndNameIgnoreCase(UUID projectId, String name);

    boolean existsByProjectIdAndNameIgnoreCase(UUID projectId, String name);

    boolean existsByProjectIdAndNameIgnoreCaseAndIdNot(UUID projectId, String name, UUID id);

    @Query("SELECT COALESCE(MAX(s.position), -1) FROM ProjectStage s WHERE s.project.id = :projectId")
    int findMaxPositionByProjectId(@Param("projectId") UUID projectId);

    @Query("SELECT s FROM ProjectStage s JOIN FETCH s.project p JOIN FETCH p.workspace WHERE s.id = :id")
    Optional<ProjectStage> findByIdWithProject(@Param("id") UUID id);
}
