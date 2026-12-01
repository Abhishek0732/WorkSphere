package com.worksphere.analytics.controller;

import com.worksphere.analytics.dto.ProjectAnalyticsResponse;
import com.worksphere.analytics.dto.WorkspaceAnalyticsResponse;
import com.worksphere.analytics.service.AnalyticsService;
import com.worksphere.common.dto.ApiResponse;
import com.worksphere.security.SecurityUtils;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    @GetMapping("/workspaces/{id}/analytics")
    public ResponseEntity<ApiResponse<WorkspaceAnalyticsResponse>> getWorkspaceAnalytics(
            @PathVariable("id") UUID workspaceId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        WorkspaceAnalyticsResponse response = analyticsService.getWorkspaceAnalytics(workspaceId, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @GetMapping("/projects/{id}/analytics")
    public ResponseEntity<ApiResponse<ProjectAnalyticsResponse>> getProjectAnalytics(
            @PathVariable("id") UUID projectId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        ProjectAnalyticsResponse response = analyticsService.getProjectAnalytics(projectId, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }
}
