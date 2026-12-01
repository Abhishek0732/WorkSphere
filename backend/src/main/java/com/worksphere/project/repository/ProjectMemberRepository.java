package com.worksphere.project.repository;

import com.worksphere.project.entity.ProjectMember;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectMemberRepository extends JpaRepository<ProjectMember, UUID> {

    @Query("SELECT pm FROM ProjectMember pm JOIN FETCH pm.user WHERE pm.project.id = :projectId AND pm.user.id = :userId")
    Optional<ProjectMember> findByProjectIdAndUserId(@Param("projectId") UUID projectId, @Param("userId") UUID userId);

    boolean existsByProjectIdAndUserId(UUID projectId, UUID userId);

    @Query("SELECT pm FROM ProjectMember pm JOIN FETCH pm.user "
            + "WHERE pm.project.id IN :projectIds AND pm.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER "
            + "ORDER BY pm.joinedAt ASC")
    List<ProjectMember> findManagersByProjectIds(@Param("projectIds") List<UUID> projectIds);

    @Query("SELECT pm FROM ProjectMember pm JOIN FETCH pm.user "
            + "WHERE pm.project.id = :projectId AND pm.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER "
            + "ORDER BY pm.joinedAt ASC")
    List<ProjectMember> findManagersByProjectId(@Param("projectId") UUID projectId);

    @Query(
            value = "SELECT pm FROM ProjectMember pm JOIN FETCH pm.user WHERE pm.project.id = :projectId",
            countQuery = "SELECT COUNT(pm) FROM ProjectMember pm WHERE pm.project.id = :projectId"
    )
    Page<ProjectMember> findAllByProjectIdWithUser(@Param("projectId") UUID projectId, Pageable pageable);

    long countByProjectId(UUID projectId);
}
