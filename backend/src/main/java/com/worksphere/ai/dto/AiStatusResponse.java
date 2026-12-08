package com.worksphere.ai.dto;

/**
 * Exposes whether the Gemini AI assistant is enabled and configured on the server.
 */
public record AiStatusResponse(
        boolean enabled,
        boolean configured,
        String model
) {
}
