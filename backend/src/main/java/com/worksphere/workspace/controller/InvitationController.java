package com.worksphere.workspace.controller;

import com.worksphere.common.dto.ApiResponse;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.security.SecurityUtils;
import com.worksphere.workspace.dto.InvitationResponse;
import com.worksphere.workspace.dto.WorkspaceMemberResponse;
import com.worksphere.workspace.service.InvitationService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/invitations")
@RequiredArgsConstructor
public class InvitationController {

    private final InvitationService invitationService;

    @GetMapping("/my")
    public ResponseEntity<ApiResponse<PagedResponse<InvitationResponse>>> listMyPendingInvitations(
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<InvitationResponse> response = invitationService.listMyPendingInvitations(currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @PostMapping("/{token}/accept")
    public ResponseEntity<ApiResponse<WorkspaceMemberResponse>> acceptInvitation(
            @PathVariable("token") String token) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        WorkspaceMemberResponse member = invitationService.acceptInvitation(token, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Invitation accepted successfully", member));
    }

    @PostMapping("/{token}/decline")
    public ResponseEntity<ApiResponse<InvitationResponse>> declineInvitation(
            @PathVariable("token") String token) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        InvitationResponse invitation = invitationService.declineInvitation(token, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Invitation declined", invitation));
    }
}
