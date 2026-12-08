package com.worksphere.ai.dto;

/**
 * Deep-linkable entity referenced while answering a user's AI query.
 */
public record AiReferenceDto(
        String type,
        String id,
        String title,
        String subtitle,
        String url
) {
}
