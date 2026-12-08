package com.worksphere.ai.client;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.function.Consumer;

/**
 * Client abstraction for invoking the Gemini API with tool definitions.
 */
public interface GeminiClient {

    GeminiTurnResponse generateContent(
            String systemInstruction,
            List<JsonNode> contents,
            List<JsonNode> functionDeclarations
    );

    GeminiTurnResponse streamGenerateContent(
            String systemInstruction,
            List<JsonNode> contents,
            List<JsonNode> functionDeclarations,
            Consumer<String> onTextChunk
    );
}
