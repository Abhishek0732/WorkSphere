package com.worksphere.user.dto;

public record UserPreferencesDto(
        Boolean muteTaskAssigned,
        Boolean muteTaskUpdated,
        Boolean muteTaskStatus,
        Boolean muteCommentMention,
        Boolean muteTaskComment,
        Boolean muteDueReminder,
        Boolean emailDigestEnabled,
        String theme
) {
}
