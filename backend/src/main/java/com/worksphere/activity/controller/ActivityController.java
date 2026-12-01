package com.worksphere.activity.controller;

import com.worksphere.activity.dto.ActivityLogResponse;
import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.common.dto.ApiResponse;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.security.SecurityUtils;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ActivityController {

    private final ActivityLogService activityLogService;

    @GetMapping("/workspaces/{id}/activities")
    public ResponseEntity<ApiResponse<PagedResponse<ActivityLogResponse>>> listActivities(
            @PathVariable("id") UUID workspaceId,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<ActivityLogResponse> response = activityLogService.listWorkspaceActivities(workspaceId, currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }
}
