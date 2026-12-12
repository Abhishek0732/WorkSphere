package com.worksphere.task.mapper;

import com.worksphere.task.dto.LabelDto;
import com.worksphere.task.dto.TaskResponse;
import com.worksphere.task.entity.Task;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class TaskMapper {

    public TaskResponse toResponse(Task task) {
        return toResponse(task, 0L, 0L, 0L, 0L, false, 0L, 0L, List.of());
    }

    public TaskResponse toResponse(Task task,
                                   long subtaskCount,
                                   long completedSubtaskCount,
                                   long attachmentCount,
                                   long watcherCount,
                                   boolean watching,
                                   long blockedByCount,
                                   long blockingCount,
                                   List<LabelDto> labels) {
        UUID stageId = task.getStage() != null ? task.getStage().getId() : null;
        boolean stageDone = task.getStage() != null && task.getStage().isDone();
        String statusLabel = task.getStage() != null ? task.getStage().getName() : task.getStatus();

        return new TaskResponse(
                task.getId(),
                task.getProject().getId(),
                task.getProject().getName(),
                task.getTaskKey(),
                stageId,
                stageDone,
                task.getPosition(),
                task.getTitle(),
                task.getDescription(),
                statusLabel,
                task.getPriority(),
                task.getDueDate(),
                task.getAssignee() != null ? task.getAssignee().getId() : null,
                task.getAssignee() != null ? task.getAssignee().getName() : null,
                task.getAssignee() != null ? task.getAssignee().getEmail() : null,
                task.getAssignee() != null ? task.getAssignee().getAvatarUrl() : null,
                task.getCreatedBy().getId(),
                task.getCreatedBy().getName(),
                task.getCreatedBy().getAvatarUrl(),
                task.getVersion(),
                subtaskCount,
                completedSubtaskCount,
                attachmentCount,
                watcherCount,
                watching,
                blockedByCount,
                blockingCount,
                labels != null ? labels : List.of(),
                task.isDeleted(),
                task.getDeletedAt(),
                task.getCreatedAt(),
                task.getUpdatedAt()
        );
    }
}
