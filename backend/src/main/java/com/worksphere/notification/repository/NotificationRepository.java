package com.worksphere.notification.repository;

import com.worksphere.notification.entity.Notification;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    @Query(
            value = "SELECT n FROM Notification n WHERE n.recipient.id = :userId",
            countQuery = "SELECT COUNT(n) FROM Notification n WHERE n.recipient.id = :userId"
    )
    Page<Notification> findAllByRecipientId(@Param("userId") UUID userId, Pageable pageable);

    Optional<Notification> findByIdAndRecipientId(UUID id, UUID userId);

    long countByRecipientIdAndReadFalse(UUID userId);

    @Modifying
    @Query("UPDATE Notification n SET n.read = true WHERE n.recipient.id = :userId AND n.read = false")
    int markAllAsReadForUser(@Param("userId") UUID userId);

    @Modifying
    @Query("DELETE FROM Notification n WHERE n.recipient.id = :userId")
    int deleteAllByRecipientId(@Param("userId") UUID userId);
}
