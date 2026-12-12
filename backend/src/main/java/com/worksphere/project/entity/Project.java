package com.worksphere.project.entity;

import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.workspace.entity.Workspace;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "projects")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(columnDefinition = "CHAR(36)", length = 36, nullable = false, updatable = false)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    private Workspace workspace;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(name = "project_key", length = 12)
    private String projectKey;

    @Column(name = "task_seq", nullable = false)
    @Builder.Default
    private int taskSeq = 0;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private ProjectStatus status = ProjectStatus.PLANNED;

    @Column(name = "start_date")
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(nullable = false)
    @Builder.Default
    private boolean deleted = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
        if (status == null) {
            status = ProjectStatus.PLANNED;
        }
        if (projectKey == null || projectKey.isBlank()) {
            projectKey = deriveProjectKey(name);
        }
    }

    public static String deriveProjectKey(String rawName) {
        if (rawName == null || rawName.isBlank()) {
            return "PRJ";
        }
        String[] words = rawName.trim().toUpperCase(java.util.Locale.ROOT).split("[^A-Z0-9]+");
        StringBuilder initials = new StringBuilder();
        for (String w : words) {
            if (!w.isEmpty()) {
                initials.append(w.charAt(0));
            }
            if (initials.length() >= 4) {
                break;
            }
        }
        if (initials.length() >= 2) {
            return initials.toString();
        }
        String compact = rawName.toUpperCase(java.util.Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        if (compact.length() >= 3) {
            return compact.substring(0, Math.min(4, compact.length()));
        }
        return compact.isEmpty() ? "PRJ" : compact;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }
}
