package com.worksphere.workspace.repository;

import com.worksphere.workspace.entity.Invitation;
import com.worksphere.workspace.enums.InvitationStatus;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InvitationRepository extends JpaRepository<Invitation, UUID> {

    @Query("SELECT i FROM Invitation i JOIN FETCH i.workspace w JOIN FETCH w.owner JOIN FETCH i.invitedBy "
            + "WHERE i.token = :token")
    Optional<Invitation> findByTokenWithDetails(@Param("token") String token);

    @Query("SELECT i FROM Invitation i JOIN FETCH i.workspace JOIN FETCH i.invitedBy "
            + "WHERE i.id = :id AND i.workspace.id = :workspaceId")
    Optional<Invitation> findByIdAndWorkspaceId(@Param("id") UUID id, @Param("workspaceId") UUID workspaceId);

    boolean existsByWorkspaceIdAndEmailIgnoreCaseAndStatus(UUID workspaceId, String email, InvitationStatus status);

    @Query(
            value = "SELECT i FROM Invitation i JOIN FETCH i.workspace JOIN FETCH i.invitedBy "
                    + "WHERE i.workspace.id = :workspaceId",
            countQuery = "SELECT COUNT(i) FROM Invitation i WHERE i.workspace.id = :workspaceId"
    )
    Page<Invitation> findAllByWorkspaceId(@Param("workspaceId") UUID workspaceId, Pageable pageable);

    @Query(
            value = "SELECT i FROM Invitation i JOIN FETCH i.workspace w JOIN FETCH i.invitedBy "
                    + "WHERE LOWER(i.email) = LOWER(:email) AND i.status = :status AND w.deleted = false",
            countQuery = "SELECT COUNT(i) FROM Invitation i JOIN i.workspace w "
                    + "WHERE LOWER(i.email) = LOWER(:email) AND i.status = :status AND w.deleted = false"
    )
    Page<Invitation> findAllByEmailAndStatus(@Param("email") String email,
                                             @Param("status") InvitationStatus status,
                                             Pageable pageable);
}
