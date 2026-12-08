package com.worksphere.ai.client;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;

/**
 * Parsed single turn returned by the Gemini generateContent endpoint.
 */
public record GeminiTurnResponse(
        String text,
        List<GeminiFunctionCall> functionCalls,
        JsonNode rawModelContent
) {

    public record GeminiFunctionCall(
            String name,
            JsonNode args
    ) {
    }
}
