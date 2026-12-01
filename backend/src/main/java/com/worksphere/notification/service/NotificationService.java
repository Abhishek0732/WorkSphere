package com.worksphere.notification.service;

import com.worksphere.common.dto.PagedResponse;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.notification.dto.NotificationResponse;
import com.worksphere.notification.entity.Notification;
import com.worksphere.notification.repository.NotificationRepository;
import com.worksphere.user.entity.User;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;

    @Transactional(readOnly = true)
    public PagedResponse<NotificationResponse> listMyNotifications(UUID currentUserId, Pageable pageable) {
        Page<NotificationResponse> page = notificationRepository.findAllByRecipientId(currentUserId, pageable)
                .map(this::toResponse);
        return PagedResponse.from(page);
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(UUID currentUserId) {
        return notificationRepository.countByRecipientIdAndReadFalse(currentUserId);
    }

    @Transactional
    public NotificationResponse markAsRead(UUID notificationId, UUID currentUserId) {
        Notification notification = notificationRepository.findByIdAndRecipientId(notificationId, currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        notification.setRead(true);
        return toResponse(notificationRepository.save(notification));
    }

    @Transactional
    public void markAllAsRead(UUID currentUserId) {
        notificationRepository.markAllAsReadForUser(currentUserId);
    }

    @Transactional
    public void deleteNotification(UUID notificationId, UUID currentUserId) {
        Notification notification = notificationRepository.findByIdAndRecipientId(notificationId, currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        notificationRepository.delete(notification);
    }

    @Transactional
    public void deleteAllNotifications(UUID currentUserId) {
        notificationRepository.deleteAllByRecipientId(currentUserId);
    }

    @Transactional
    public Notification sendNotification(User recipient, String title, String message, String type, UUID referenceId) {
        String safeTitle = truncate(title, 200);
        String safeType = type != null ? truncate(type, 50) : "SYSTEM";
        Notification notification = Notification.builder()
                .recipient(recipient)
                .title(safeTitle)
                .message(message != null ? message : "")
                .type(safeType)
                .read(false)
                .referenceId(referenceId)
                .build();
        return notificationRepository.save(notification);
    }

    private String truncate(String value, int maxLength) {
        if (value == null) {
            return "";
        }
        if (value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength - 3) + "...";
    }

    private NotificationResponse toResponse(Notification n) {
        return new NotificationResponse(
                n.getId(),
                n.getTitle(),
                n.getMessage(),
                n.getType(),
                n.isRead(),
                n.getReferenceId(),
                n.getCreatedAt()
        );
    }
}
