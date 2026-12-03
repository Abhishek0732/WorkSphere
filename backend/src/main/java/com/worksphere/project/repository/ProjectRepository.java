package com.worksphere.project.repository;

import com.worksphere.project.entity.Project;
import com.worksphere.project.enums.ProjectStatus;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<Project, UUID> {

    @Query("SELECT p FROM Project p JOIN FETCH p.workspace w JOIN FETCH w.owner WHERE p.id = :id AND p.deleted = false")
    Optional<Project> findActiveByIdWithWorkspace(@Param("id") UUID id);

    @Query(
            value = "SELECT p FROM Project p WHERE p.workspace.id = :workspaceId AND p.deleted = false "
                    + "AND (:status IS NULL OR p.status = :status) "
                    + "AND (:search IS NULL OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(p.description, '')) LIKE LOWER(CONCAT('%', :search, '%'))) "
                    + "AND (:managerId IS NULL OR EXISTS ("
                    + "     SELECT pm FROM ProjectMember pm WHERE pm.project = p "
                    + "     AND pm.user.id = :managerId "
                    + "     AND pm.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER))",
            countQuery = "SELECT COUNT(p) FROM Project p WHERE p.workspace.id = :workspaceId AND p.deleted = false "
                    + "AND (:status IS NULL OR p.status = :status) "
                    + "AND (:search IS NULL OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(p.description, '')) LIKE LOWER(CONCAT('%', :search, '%'))) "
                    + "AND (:managerId IS NULL OR EXISTS ("
                    + "     SELECT pm FROM ProjectMember pm WHERE pm.project = p "
                    + "     AND pm.user.id = :managerId "
                    + "     AND pm.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER))"
    )
    Page<Project> findAllActiveByWorkspaceId(@Param("workspaceId") UUID workspaceId,
                                             @Param("status") ProjectStatus status,
                                             @Param("search") String search,
                                             @Param("managerId") UUID managerId,
                                             Pageable pageable);

    @Query(
            value = "SELECT p FROM Project p WHERE p.workspace.id = :workspaceId AND p.deleted = false "
                    + "AND (:status IS NULL OR p.status = :status) "
                    + "AND (:search IS NULL OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(p.description, '')) LIKE LOWER(CONCAT('%', :search, '%'))) "
                    + "AND (:managerId IS NULL OR EXISTS ("
                    + "     SELECT pm FROM ProjectMember pm WHERE pm.project = p "
                    + "     AND pm.user.id = :managerId "
                    + "     AND pm.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER)) "
                    + "ORDER BY COALESCE((SELECT MIN(pmLead.user.name) FROM ProjectMember pmLead "
                    + "     WHERE pmLead.project = p AND pmLead.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER), 'zzzz') ASC, p.createdAt DESC",
            countQuery = "SELECT COUNT(p) FROM Project p WHERE p.workspace.id = :workspaceId AND p.deleted = false "
                    + "AND (:status IS NULL OR p.status = :status) "
                    + "AND (:search IS NULL OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(p.description, '')) LIKE LOWER(CONCAT('%', :search, '%'))) "
                    + "AND (:managerId IS NULL OR EXISTS ("
                    + "     SELECT pm FROM ProjectMember pm WHERE pm.project = p "
                    + "     AND pm.user.id = :managerId "
                    + "     AND pm.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER))"
    )
    Page<Project> findAllActiveByWorkspaceIdOrderByLeadAsc(@Param("workspaceId") UUID workspaceId,
                                                           @Param("status") ProjectStatus status,
                                                           @Param("search") String search,
                                                           @Param("managerId") UUID managerId,
                                                           Pageable pageable);

    @Query(
            value = "SELECT p FROM Project p WHERE p.workspace.id = :workspaceId AND p.deleted = false "
                    + "AND (:status IS NULL OR p.status = :status) "
                    + "AND (:search IS NULL OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(p.description, '')) LIKE LOWER(CONCAT('%', :search, '%'))) "
                    + "AND (:managerId IS NULL OR EXISTS ("
                    + "     SELECT pm FROM ProjectMember pm WHERE pm.project = p "
                    + "     AND pm.user.id = :managerId "
                    + "     AND pm.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER)) "
                    + "ORDER BY COALESCE((SELECT MIN(pmLead.user.name) FROM ProjectMember pmLead "
                    + "     WHERE pmLead.project = p AND pmLead.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER), '') DESC, p.createdAt DESC",
            countQuery = "SELECT COUNT(p) FROM Project p WHERE p.workspace.id = :workspaceId AND p.deleted = false "
                    + "AND (:status IS NULL OR p.status = :status) "
                    + "AND (:search IS NULL OR LOWER(p.name) LIKE LOWER(CONCAT('%', :search, '%')) "
                    + "     OR LOWER(COALESCE(p.description, '')) LIKE LOWER(CONCAT('%', :search, '%'))) "
                    + "AND (:managerId IS NULL OR EXISTS ("
                    + "     SELECT pm FROM ProjectMember pm WHERE pm.project = p "
                    + "     AND pm.user.id = :managerId "
                    + "     AND pm.role = com.worksphere.project.enums.ProjectMemberRole.MANAGER))"
    )
    Page<Project> findAllActiveByWorkspaceIdOrderByLeadDesc(@Param("workspaceId") UUID workspaceId,
                                                            @Param("status") ProjectStatus status,
                                                            @Param("search") String search,
                                                            @Param("managerId") UUID managerId,
                                                            Pageable pageable);

    boolean existsByIdAndWorkspaceIdAndDeletedFalse(UUID id, UUID workspaceId);

    @Query("SELECT COUNT(p) FROM Project p WHERE p.workspace.id = :workspaceId AND p.deleted = false")
    long countActiveByWorkspaceId(@Param("workspaceId") UUID workspaceId);
}
