package com.worksphere.workspace.repository;

import com.worksphere.workspace.entity.WorkspaceMember;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WorkspaceMemberRepository extends JpaRepository<WorkspaceMember, UUID> {

    @Query("SELECT wm FROM WorkspaceMember wm JOIN FETCH wm.user "
            + "WHERE wm.workspace.id = :workspaceId AND wm.user.id = :userId")
    Optional<WorkspaceMember> findByWorkspaceIdAndUserId(@Param("workspaceId") UUID workspaceId,
                                                         @Param("userId") UUID userId);

    @Query("SELECT wm FROM WorkspaceMember wm "
            + "WHERE wm.user.id = :userId AND wm.workspace.id IN :workspaceIds")
    List<WorkspaceMember> findAllByUserIdAndWorkspaceIds(@Param("userId") UUID userId,
                                                         @Param("workspaceIds") Collection<UUID> workspaceIds);

    boolean existsByWorkspaceIdAndUserId(UUID workspaceId, UUID userId);

    @Query("SELECT CASE WHEN COUNT(wm) > 0 THEN true ELSE false END "
            + "FROM WorkspaceMember wm "
            + "WHERE wm.workspace.id = :workspaceId AND LOWER(wm.user.email) = LOWER(:email)")
    boolean existsByWorkspaceIdAndUserEmail(@Param("workspaceId") UUID workspaceId,
                                            @Param("email") String email);

    @Query("SELECT wm FROM WorkspaceMember wm JOIN FETCH wm.user "
            + "WHERE wm.workspace.id = :workspaceId")
    List<WorkspaceMember> findAllByWorkspaceIdWithUser(@Param("workspaceId") UUID workspaceId);

    @Query(
            value = "SELECT wm FROM WorkspaceMember wm JOIN FETCH wm.user "
                    + "WHERE wm.workspace.id = :workspaceId",
            countQuery = "SELECT COUNT(wm) FROM WorkspaceMember wm WHERE wm.workspace.id = :workspaceId"
    )
    Page<WorkspaceMember> findAllByWorkspaceIdWithUser(@Param("workspaceId") UUID workspaceId,
                                                       Pageable pageable);

    long countByWorkspaceId(UUID workspaceId);
}
