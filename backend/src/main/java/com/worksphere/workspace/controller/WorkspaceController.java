package com.worksphere.workspace.controller;

import com.worksphere.common.dto.ApiResponse;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.security.SecurityUtils;
import com.worksphere.workspace.dto.CreateWorkspaceRequest;
import com.worksphere.workspace.dto.InvitationResponse;
import com.worksphere.workspace.dto.InviteMemberRequest;
import com.worksphere.workspace.dto.UpdateMemberRoleRequest;
import com.worksphere.workspace.dto.UpdateWorkspaceRequest;
import com.worksphere.workspace.dto.WorkspaceMemberResponse;
import com.worksphere.workspace.dto.WorkspaceResponse;
import com.worksphere.workspace.service.InvitationService;
import com.worksphere.workspace.service.WorkspaceService;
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
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/workspaces")
@RequiredArgsConstructor
public class WorkspaceController {

    private final WorkspaceService workspaceService;
    private final InvitationService invitationService;

    @PostMapping
    public ResponseEntity<ApiResponse<WorkspaceResponse>> createWorkspace(
            @Valid @RequestBody CreateWorkspaceRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        WorkspaceResponse created = workspaceService.createWorkspace(request, currentUserId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Workspace created successfully", created));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<PagedResponse<WorkspaceResponse>>> listWorkspaces(
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<WorkspaceResponse> response = workspaceService.listWorkspaces(currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<WorkspaceResponse>> getWorkspace(@PathVariable("id") UUID id) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        WorkspaceResponse workspace = workspaceService.getWorkspace(id, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok(workspace));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<WorkspaceResponse>> updateWorkspace(
            @PathVariable("id") UUID id,
            @Valid @RequestBody UpdateWorkspaceRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        WorkspaceResponse updated = workspaceService.updateWorkspace(id, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Workspace updated successfully", updated));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteWorkspace(@PathVariable("id") UUID id) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        workspaceService.deleteWorkspace(id, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Workspace deleted successfully"));
    }

    @GetMapping("/{id}/members")
    public ResponseEntity<ApiResponse<PagedResponse<WorkspaceMemberResponse>>> listMembers(
            @PathVariable("id") UUID id,
            @PageableDefault(size = 20, sort = "joinedAt", direction = Sort.Direction.ASC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<WorkspaceMemberResponse> response = workspaceService.listMembers(id, currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @PostMapping("/{id}/members")
    public ResponseEntity<ApiResponse<InvitationResponse>> inviteMember(
            @PathVariable("id") UUID id,
            @Valid @RequestBody InviteMemberRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        InvitationResponse invitation = invitationService.inviteMember(id, request, currentUserId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Invitation sent successfully", invitation));
    }

    @PutMapping("/{id}/members/{userId}")
    public ResponseEntity<ApiResponse<WorkspaceMemberResponse>> updateMemberRole(
            @PathVariable("id") UUID id,
            @PathVariable("userId") UUID targetUserId,
            @Valid @RequestBody UpdateMemberRoleRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        WorkspaceMemberResponse response = workspaceService.updateMemberRole(id, targetUserId, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Member role updated successfully", response));
    }

    @DeleteMapping("/{id}/members/me")
    public ResponseEntity<ApiResponse<Void>> leaveWorkspace(@PathVariable("id") UUID id) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        workspaceService.removeMember(id, currentUserId, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("You have left the workspace"));
    }

    @DeleteMapping("/{id}/members/{userId}")
    public ResponseEntity<ApiResponse<Void>> removeMember(
            @PathVariable("id") UUID id,
            @PathVariable("userId") UUID targetUserId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        workspaceService.removeMember(id, targetUserId, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Member removed successfully"));
    }

    @GetMapping("/{id}/invitations")
    public ResponseEntity<ApiResponse<PagedResponse<InvitationResponse>>> listInvitations(
            @PathVariable("id") UUID id,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<InvitationResponse> response = invitationService.listWorkspaceInvitations(id, currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @DeleteMapping("/{id}/invitations/{invitationId}")
    public ResponseEntity<ApiResponse<Void>> revokeInvitation(
            @PathVariable("id") UUID id,
            @PathVariable("invitationId") UUID invitationId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        invitationService.revokeInvitation(id, invitationId, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Invitation revoked successfully"));
    }
}
