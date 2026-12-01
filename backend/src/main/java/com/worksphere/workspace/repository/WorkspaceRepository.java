package com.worksphere.workspace.repository;

import com.worksphere.workspace.entity.Workspace;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WorkspaceRepository extends JpaRepository<Workspace, UUID> {

    @Query("SELECT w FROM Workspace w JOIN FETCH w.owner WHERE w.id = :id AND w.deleted = false")
    Optional<Workspace> findActiveByIdWithOwner(@Param("id") UUID id);

    @Query(
            value = "SELECT w FROM Workspace w JOIN FETCH w.owner "
                    + "WHERE w.deleted = false AND EXISTS ("
                    + "  SELECT 1 FROM WorkspaceMember wm WHERE wm.workspace = w AND wm.user.id = :userId"
                    + ")",
            countQuery = "SELECT COUNT(w) FROM Workspace w "
                    + "WHERE w.deleted = false AND EXISTS ("
                    + "  SELECT 1 FROM WorkspaceMember wm WHERE wm.workspace = w AND wm.user.id = :userId"
                    + ")"
    )
    Page<Workspace> findAllActiveForUser(@Param("userId") UUID userId, Pageable pageable);
}
