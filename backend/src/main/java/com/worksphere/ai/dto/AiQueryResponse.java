package com.worksphere.ai.dto;

import java.util.List;

/**
 * Structured answer returned by the WorkSphere AI assistant along with clickable entity links.
 */
public record AiQueryResponse(
        String answer,
        List<AiReferenceDto> references,
        List<String> toolsUsed
) {
}
