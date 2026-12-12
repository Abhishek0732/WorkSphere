package com.worksphere.task.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "task_labels")
@IdClass(TaskLabel.TaskLabelId.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TaskLabel {

    @Id
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "task_id", columnDefinition = "CHAR(36)", length = 36, nullable = false)
    private UUID taskId;

    @Id
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "label_id", columnDefinition = "CHAR(36)", length = 36, nullable = false)
    private UUID labelId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "label_id", insertable = false, updatable = false)
    private ProjectLabel label;

    @NoArgsConstructor
    @AllArgsConstructor
    @EqualsAndHashCode
    public static class TaskLabelId implements Serializable {
        private UUID taskId;
        private UUID labelId;
    }
}
