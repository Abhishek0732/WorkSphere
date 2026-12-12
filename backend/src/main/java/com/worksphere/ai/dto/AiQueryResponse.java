package com.worksphere.ai.dto;

import java.util.List;
import java.util.UUID;

/**
 * Structured answer returned by the WorkSphere AI assistant along with clickable entity links and action proposals.
 */
public record AiQueryResponse(
        String answer,
        List<AiReferenceDto> references,
        List<String> toolsUsed,
        UUID conversationId,
        List<AiActionProposalDto> proposedActions
) {
    public AiQueryResponse(String answer, List<AiReferenceDto> references, List<String> toolsUsed) {
        this(answer, references, toolsUsed, null, List.of());
    }
}
