package com.worksphere.activity.repository;

import com.worksphere.activity.entity.ActivityLog;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ActivityLogRepository extends JpaRepository<ActivityLog, UUID> {

    @Query(
            value = "SELECT a FROM ActivityLog a JOIN FETCH a.user WHERE a.workspace.id = :workspaceId",
            countQuery = "SELECT COUNT(a) FROM ActivityLog a WHERE a.workspace.id = :workspaceId"
    )
    Page<ActivityLog> findAllByWorkspaceIdWithUser(@Param("workspaceId") UUID workspaceId, Pageable pageable);

    @Query(
            value = "SELECT a FROM ActivityLog a JOIN FETCH a.user WHERE a.entityId = :entityId",
            countQuery = "SELECT COUNT(a) FROM ActivityLog a WHERE a.entityId = :entityId"
    )
    Page<ActivityLog> findAllByEntityIdWithUser(@Param("entityId") UUID entityId, Pageable pageable);
}
