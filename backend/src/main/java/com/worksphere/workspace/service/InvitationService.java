package com.worksphere.workspace.service;

import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.auth.service.TokenHashService;
import org.springframework.beans.factory.annotation.Autowired;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ConflictException;
import com.worksphere.common.exception.ForbiddenException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.repository.UserRepository;
import com.worksphere.workspace.dto.InvitationResponse;
import com.worksphere.workspace.dto.InviteMemberRequest;
import com.worksphere.workspace.dto.WorkspaceMemberResponse;
import com.worksphere.workspace.entity.Invitation;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.enums.InvitationStatus;
import com.worksphere.workspace.mapper.WorkspaceMapper;
import com.worksphere.workspace.repository.InvitationRepository;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class InvitationService {

    private static final Duration INVITATION_TTL = Duration.ofDays(7);
    private static final Set<Role> WORKSPACE_ADMINS = Set.of(Role.WORKSPACE_ADMIN);

    private final InvitationRepository invitationRepository;
    private final WorkspaceMemberRepository memberRepository;
    private final UserRepository userRepository;
    private final WorkspaceAccessService accessService;
    private final TokenHashService tokenService;
    private final WorkspaceMapper mapper;

    @Autowired(required = false)
    private ActivityLogService activityLogService;

    @Transactional
    public InvitationResponse inviteMember(UUID workspaceId, InviteMemberRequest request, UUID currentUserId) {
        accessService.requireAnyRole(workspaceId, currentUserId, WORKSPACE_ADMINS);
        accessService.validateAssignableRole(request.role());

        Workspace workspace = accessService.requireActiveWorkspace(workspaceId);
        User inviter = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (memberRepository.existsByWorkspaceIdAndUserEmail(workspaceId, normalizedEmail)) {
            throw new ConflictException("User is already a member of this workspace");
        }
        if (invitationRepository.existsByWorkspaceIdAndEmailIgnoreCaseAndStatus(
                workspaceId, normalizedEmail, InvitationStatus.PENDING)) {
            throw new ConflictException("A pending invitation already exists for this email");
        }

        Invitation invitation = Invitation.builder()
                .workspace(workspace)
                .invitedBy(inviter)
                .email(normalizedEmail)
                .role(request.role())
                .token(tokenService.generateOpaqueToken())
                .status(InvitationStatus.PENDING)
                .expiresAt(Instant.now().plus(INVITATION_TTL))
                .build();

        Invitation saved = invitationRepository.save(invitation);
        if (activityLogService != null) {
            activityLogService.record(
                    workspace,
                    inviter,
                    "INVITED_MEMBER",
                    "WORKSPACE",
                    workspaceId,
                    "Invited " + normalizedEmail + " as " + request.role().name()
            );
        }
        return mapper.toInvitationResponse(saved);
    }

    @Transactional(readOnly = true)
    public PagedResponse<InvitationResponse> listWorkspaceInvitations(UUID workspaceId,
                                                                      UUID currentUserId,
                                                                      Pageable pageable) {
        accessService.requireAnyRole(workspaceId, currentUserId, WORKSPACE_ADMINS);
        Page<InvitationResponse> page = invitationRepository.findAllByWorkspaceId(workspaceId, pageable)
                .map(mapper::toInvitationResponse);
        return PagedResponse.from(page);
    }

    @Transactional
    public void revokeInvitation(UUID workspaceId, UUID invitationId, UUID currentUserId) {
        accessService.requireAnyRole(workspaceId, currentUserId, WORKSPACE_ADMINS);
        Invitation invitation = invitationRepository.findByIdAndWorkspaceId(invitationId, workspaceId)
                .orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));
        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw new BadRequestException("Only pending invitations can be revoked");
        }
        invitation.setStatus(InvitationStatus.REVOKED);
        invitation.setRespondedAt(Instant.now());
        invitationRepository.save(invitation);
    }

    @Transactional(readOnly = true)
    public PagedResponse<InvitationResponse> listMyPendingInvitations(UUID currentUserId, Pageable pageable) {
        User user = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Page<InvitationResponse> page = invitationRepository
                .findAllByEmailAndStatus(user.getEmail(), InvitationStatus.PENDING, pageable)
                .map(mapper::toInvitationResponse);
        return PagedResponse.from(page);
    }

    @Transactional
    public WorkspaceMemberResponse acceptInvitation(String token, UUID currentUserId) {
        User currentUser = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Invitation invitation = validatePendingInvitation(token, currentUser);

        if (memberRepository.existsByWorkspaceIdAndUserId(invitation.getWorkspace().getId(), currentUserId)) {
            throw new ConflictException("You are already a member of this workspace");
        }

        WorkspaceMember member = WorkspaceMember.builder()
                .workspace(invitation.getWorkspace())
                .user(currentUser)
                .role(invitation.getRole())
                .build();
        WorkspaceMember savedMember = memberRepository.save(member);

        invitation.setStatus(InvitationStatus.ACCEPTED);
        invitation.setRespondedAt(Instant.now());
        invitationRepository.save(invitation);

        if (activityLogService != null) {
            activityLogService.record(
                    invitation.getWorkspace(),
                    currentUser,
                    "ACCEPTED_INVITATION",
                    "WORKSPACE",
                    invitation.getWorkspace().getId(),
                    currentUser.getName() + " joined the workspace"
            );
        }

        return mapper.toMemberResponse(savedMember);
    }

    @Transactional
    public InvitationResponse declineInvitation(String token, UUID currentUserId) {
        User currentUser = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Invitation invitation = validatePendingInvitation(token, currentUser);

        invitation.setStatus(InvitationStatus.DECLINED);
        invitation.setRespondedAt(Instant.now());
        return mapper.toInvitationResponse(invitationRepository.save(invitation));
    }

    private Invitation validatePendingInvitation(String token, User currentUser) {
        Invitation invitation = invitationRepository.findByTokenWithDetails(token)
                .orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));

        if (invitation.getWorkspace().isDeleted()) {
            throw new ResourceNotFoundException("Workspace is no longer active");
        }
        if (!invitation.getEmail().equalsIgnoreCase(currentUser.getEmail())) {
            throw new ForbiddenException("This invitation belongs to another email address");
        }
        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw new BadRequestException("Invitation is no longer pending");
        }
        if (invitation.isExpired()) {
            invitation.setStatus(InvitationStatus.EXPIRED);
            invitation.setRespondedAt(Instant.now());
            invitationRepository.save(invitation);
            throw new BadRequestException("Invitation has expired");
        }
        return invitation;
    }
}
