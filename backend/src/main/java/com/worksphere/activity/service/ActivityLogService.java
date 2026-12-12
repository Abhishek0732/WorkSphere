package com.worksphere.activity.service;

import com.worksphere.activity.dto.ActivityLogResponse;
import com.worksphere.activity.entity.ActivityLog;
import com.worksphere.activity.repository.ActivityLogRepository;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.user.entity.User;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.service.WorkspaceAccessService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ActivityLogService {

    private final ActivityLogRepository activityLogRepository;
    private final WorkspaceAccessService workspaceAccessService;

    @Autowired(required = false)
    private UserRepository userRepository;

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

    @Transactional
    public void recordByActorId(Workspace workspace,
                                UUID actorId,
                                String action,
                                String entityType,
                                UUID entityId,
                                String details) {
        if (userRepository == null || workspace == null || actorId == null || entityId == null) {
            return;
        }
        userRepository.findById(actorId).ifPresent(actor ->
                record(workspace, actor, action, entityType, entityId, details));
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

    @Transactional(readOnly = true)
    public PagedResponse<ActivityLogResponse> listEntityActivities(UUID workspaceId,
                                                                   UUID entityId,
                                                                   UUID currentUserId,
                                                                   Pageable pageable) {
        workspaceAccessService.requireMembership(workspaceId, currentUserId);
        Page<ActivityLogResponse> page = activityLogRepository.findAllByEntityIdWithUser(entityId, pageable)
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
