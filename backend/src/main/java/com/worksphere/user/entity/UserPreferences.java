package com.worksphere.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "user_preferences")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserPreferences {

    @Id
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "user_id", columnDefinition = "CHAR(36)", length = 36, nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "mute_task_assigned", nullable = false)
    @Builder.Default
    private boolean muteTaskAssigned = false;

    @Column(name = "mute_task_updated", nullable = false)
    @Builder.Default
    private boolean muteTaskUpdated = false;

    @Column(name = "mute_task_status", nullable = false)
    @Builder.Default
    private boolean muteTaskStatus = false;

    @Column(name = "mute_comment_mention", nullable = false)
    @Builder.Default
    private boolean muteCommentMention = false;

    @Column(name = "mute_task_comment", nullable = false)
    @Builder.Default
    private boolean muteTaskComment = false;

    @Column(name = "mute_due_reminder", nullable = false)
    @Builder.Default
    private boolean muteDueReminder = false;

    @Column(name = "email_digest_enabled", nullable = false)
    @Builder.Default
    private boolean emailDigestEnabled = false;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String theme = "dark";

    @Column(name = "updated_at")
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
        if (theme == null || (!theme.equals("light") && !theme.equals("dark"))) {
            theme = "light";
        }
    }
}
