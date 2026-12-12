package com.worksphere.ai.dto;

import java.util.Map;

/**
 * Confirmed action proposal emitted by WorkSphere AI that requires explicit user confirmation before executing.
 */
public record AiActionProposalDto(
        String actionType,
        String summary,
        Map<String, Object> payload
) {
}
