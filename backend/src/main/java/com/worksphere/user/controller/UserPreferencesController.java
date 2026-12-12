package com.worksphere.user.controller;

import com.worksphere.common.dto.ApiResponse;
import com.worksphere.security.SecurityUtils;
import com.worksphere.user.dto.UserPreferencesDto;
import com.worksphere.user.entity.UserPreferences;
import com.worksphere.user.repository.UserPreferencesRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users/me/preferences")
@RequiredArgsConstructor
public class UserPreferencesController {

    private final UserPreferencesRepository preferencesRepository;
    private final TransactionTemplate transactionTemplate;

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<UserPreferencesDto>> getMyPreferences() {
        UUID userId = SecurityUtils.getCurrentUserId();
        UserPreferences prefs = preferencesRepository.findById(userId)
                .orElseGet(() -> UserPreferences.builder().userId(userId).build());
        return ResponseEntity.ok(ApiResponse.ok(toDto(prefs)));
    }

    @PutMapping
    public ResponseEntity<ApiResponse<UserPreferencesDto>> updateMyPreferences(@RequestBody UserPreferencesDto request) {
        UUID userId = SecurityUtils.getCurrentUserId();
        try {
            UserPreferences saved = savePreferencesOnce(userId, request);
            return ResponseEntity.ok(ApiResponse.ok("Preferences updated", toDto(saved)));
        } catch (DataIntegrityViolationException ex) {
            // Concurrent first-time preference writes can race on initial INSERT; retry on the persisted row.
            UserPreferences saved = savePreferencesOnce(userId, request);
            return ResponseEntity.ok(ApiResponse.ok("Preferences updated", toDto(saved)));
        }
    }

    private UserPreferences savePreferencesOnce(UUID userId, UserPreferencesDto request) {
        return transactionTemplate.execute(status -> {
            UserPreferences prefs = preferencesRepository.findById(userId)
                    .orElseGet(() -> UserPreferences.builder().userId(userId).build());

            if (request.muteTaskAssigned() != null) prefs.setMuteTaskAssigned(request.muteTaskAssigned());
            if (request.muteTaskUpdated() != null) prefs.setMuteTaskUpdated(request.muteTaskUpdated());
            if (request.muteTaskStatus() != null) prefs.setMuteTaskStatus(request.muteTaskStatus());
            if (request.muteCommentMention() != null) prefs.setMuteCommentMention(request.muteCommentMention());
            if (request.muteTaskComment() != null) prefs.setMuteTaskComment(request.muteTaskComment());
            if (request.muteDueReminder() != null) prefs.setMuteDueReminder(request.muteDueReminder());
            if (request.emailDigestEnabled() != null) prefs.setEmailDigestEnabled(request.emailDigestEnabled());
            if (request.theme() != null && !request.theme().isBlank()) {
                prefs.setTheme("light".equalsIgnoreCase(request.theme()) ? "light" : "dark");
            }

            return preferencesRepository.saveAndFlush(prefs);
        });
    }

    private UserPreferencesDto toDto(UserPreferences p) {
        return new UserPreferencesDto(
                p.isMuteTaskAssigned(),
                p.isMuteTaskUpdated(),
                p.isMuteTaskStatus(),
                p.isMuteCommentMention(),
                p.isMuteTaskComment(),
                p.isMuteDueReminder(),
                p.isEmailDigestEnabled(),
                p.getTheme()
        );
    }
}
