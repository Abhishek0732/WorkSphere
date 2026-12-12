package com.worksphere.project.controller;

import com.worksphere.common.dto.ApiResponse;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.project.dto.AddProjectMemberRequest;
import com.worksphere.project.dto.CreateProjectRequest;
import com.worksphere.project.dto.ProjectMemberResponse;
import com.worksphere.project.dto.ProjectResponse;
import com.worksphere.project.dto.UpdateProjectMemberRoleRequest;
import com.worksphere.project.dto.UpdateProjectRequest;
import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.project.service.ProjectService;
import com.worksphere.security.SecurityUtils;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ProjectController {

    private final ProjectService projectService;

    @PostMapping("/workspaces/{id}/projects")
    public ResponseEntity<ApiResponse<ProjectResponse>> createProject(
            @PathVariable("id") UUID workspaceId,
            @Valid @RequestBody CreateProjectRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        ProjectResponse project = projectService.createProject(workspaceId, request, currentUserId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Project created successfully", project));
    }

    @GetMapping("/workspaces/{id}/projects")
    public ResponseEntity<ApiResponse<PagedResponse<ProjectResponse>>> listWorkspaceProjects(
            @PathVariable("id") UUID workspaceId,
            @RequestParam(name = "status", required = false) ProjectStatus status,
            @RequestParam(name = "q", required = false) String search,
            @RequestParam(name = "managerId", required = false) UUID managerId,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<ProjectResponse> response = projectService.listWorkspaceProjects(
                workspaceId, status, search, managerId, currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @GetMapping("/projects/{id}")
    public ResponseEntity<ApiResponse<ProjectResponse>> getProject(@PathVariable("id") UUID id) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        ProjectResponse project = projectService.getProject(id, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok(project));
    }

    @PutMapping("/projects/{id}")
    public ResponseEntity<ApiResponse<ProjectResponse>> updateProject(
            @PathVariable("id") UUID id,
            @Valid @RequestBody UpdateProjectRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        ProjectResponse updated = projectService.updateProject(id, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Project updated successfully", updated));
    }

    @DeleteMapping("/projects/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteProject(@PathVariable("id") UUID id) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        projectService.deleteProject(id, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Project deleted successfully"));
    }

    @PostMapping("/projects/{id}/members")
    public ResponseEntity<ApiResponse<ProjectMemberResponse>> addMember(
            @PathVariable("id") UUID id,
            @Valid @RequestBody AddProjectMemberRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        ProjectMemberResponse member = projectService.addMember(id, request, currentUserId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Member added to project", member));
    }

    @GetMapping("/projects/{id}/members")
    public ResponseEntity<ApiResponse<PagedResponse<ProjectMemberResponse>>> listMembers(
            @PathVariable("id") UUID id,
            @PageableDefault(size = 20, sort = "joinedAt", direction = Sort.Direction.ASC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<ProjectMemberResponse> response = projectService.listMembers(id, currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @PutMapping("/projects/{id}/members/{userId}")
    public ResponseEntity<ApiResponse<ProjectMemberResponse>> updateMemberRole(
            @PathVariable("id") UUID id,
            @PathVariable("userId") UUID userId,
            @Valid @RequestBody UpdateProjectMemberRoleRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        ProjectMemberResponse updated = projectService.updateMemberRole(id, userId, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Project member role updated", updated));
    }

    @DeleteMapping("/projects/{id}/members/{userId}")
    public ResponseEntity<ApiResponse<Void>> removeMember(
            @PathVariable("id") UUID id,
            @PathVariable("userId") UUID userId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        projectService.removeMember(id, userId, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Member removed from project"));
    }
}
