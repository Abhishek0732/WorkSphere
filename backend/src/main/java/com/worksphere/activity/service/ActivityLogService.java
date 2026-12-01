package com.worksphere.activity.service;

import com.worksphere.activity.dto.ActivityLogResponse;
import com.worksphere.activity.entity.ActivityLog;
import com.worksphere.activity.repository.ActivityLogRepository;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.user.entity.User;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ActivityLogService {

    private final ActivityLogRepository activityLogRepository;
    private final WorkspaceAccessService workspaceAccessService;

    @Transactional
    public void record(Workspace workspace, User user, String action, String entityType, UUID entityId, String details) {
        ActivityLog log = ActivityLog.builder()
                .workspace(workspace)
                .user(user)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .details(details)
                .build();
        activityLogRepository.save(log);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ActivityLogResponse> listWorkspaceActivities(UUID workspaceId,
                                                                     UUID currentUserId,
                                                                     Pageable pageable) {
        workspaceAccessService.requireMembership(workspaceId, currentUserId);
        Page<ActivityLogResponse> page = activityLogRepository.findAllByWorkspaceIdWithUser(workspaceId, pageable)
                .map(this::toResponse);
        return PagedResponse.from(page);
    }

    private ActivityLogResponse toResponse(ActivityLog log) {
        return new ActivityLogResponse(
                log.getId(),
                log.getWorkspace().getId(),
                log.getUser().getId(),
                log.getUser().getName(),
                log.getAction(),
                log.getEntityType(),
                log.getEntityId(),
                log.getDetails(),
                log.getCreatedAt()
        );
    }
}
