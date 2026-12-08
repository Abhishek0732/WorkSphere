package com.worksphere.ai.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.worksphere.ai.client.GeminiTurnResponse.GeminiFunctionCall;
import com.worksphere.ai.config.GeminiProperties;
import com.worksphere.common.exception.BadRequestException;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * HTTP client calling Google Gemini's REST generateContent and streamGenerateContent APIs.
 */
@Slf4j
@Component
public class GeminiHttpClient implements GeminiClient {

    private final GeminiProperties properties;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final HttpClient streamingHttpClient;
    private final Duration requestTimeout;

    public GeminiHttpClient(GeminiProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        int timeoutMs = properties.timeoutMs() > 0 ? properties.timeoutMs() : 20_000;
        this.requestTimeout = Duration.ofMillis(Math.max(timeoutMs, 15_000));

        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(Math.min(timeoutMs, 10_000)));
        requestFactory.setReadTimeout(this.requestTimeout);
        this.restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .build();

        this.streamingHttpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(Math.min(timeoutMs, 10_000)))
                .build();
    }

    @Override
    public GeminiTurnResponse generateContent(String systemInstruction,
                                              List<JsonNode> contents,
                                              List<JsonNode> functionDeclarations) {
        String endpoint = resolveModelEndpoint(":generateContent");
        ObjectNode requestBody = buildRequestPayload(systemInstruction, contents, functionDeclarations);

        try {
            String rawResponse = restClient.post()
                    .uri(endpoint)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("x-goog-api-key", properties.apiKey().trim())
                    .body(requestBody)
                    .retrieve()
                    .body(String.class);

            if (!StringUtils.hasText(rawResponse)) {
                throw new BadRequestException("Empty response received from Gemini API.");
            }
            return parseResponse(objectMapper.readTree(rawResponse));
        } catch (RestClientResponseException ex) {
            throw translateHttpError(ex.getStatusCode().value(), ex.getResponseBodyAsString());
        } catch (BadRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Unexpected failure calling Gemini API: {}", ex.getMessage(), ex);
            throw new BadRequestException("AI assistant is temporarily unavailable. Please try again.");
        }
    }

    @Override
    public GeminiTurnResponse streamGenerateContent(String systemInstruction,
                                                    List<JsonNode> contents,
                                                    List<JsonNode> functionDeclarations,
                                                    Consumer<String> onTextChunk) {
        String endpoint = resolveModelEndpoint(":streamGenerateContent?alt=sse");
        ObjectNode requestBody = buildRequestPayload(systemInstruction, contents, functionDeclarations);

        try {
            String payloadJson = objectMapper.writeValueAsString(requestBody);
            HttpRequest httpRequest = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(requestTimeout)
                    .header("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                    .header("Accept", MediaType.TEXT_EVENT_STREAM_VALUE)
                    .header("x-goog-api-key", properties.apiKey().trim())
                    .POST(HttpRequest.BodyPublishers.ofString(payloadJson, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<InputStream> response = streamingHttpClient.send(
                    httpRequest, HttpResponse.BodyHandlers.ofInputStream());

            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                try (InputStream errStream = response.body()) {
                    String errBody = new String(errStream.readAllBytes(), StandardCharsets.UTF_8);
                    throw translateHttpError(response.statusCode(), errBody);
                }
            }

            StringBuilder textBuilder = new StringBuilder();
            List<GeminiFunctionCall> calls = new ArrayList<>();
            ArrayNode collectedParts = objectMapper.createArrayNode();

            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(response.body(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    if (!line.startsWith("data:")) {
                        continue;
                    }
                    String jsonChunk = line.substring(5).trim();
                    if (jsonChunk.isEmpty() || "[DONE]".equals(jsonChunk)) {
                        continue;
                    }

                    JsonNode chunkRoot = objectMapper.readTree(jsonChunk);
                    JsonNode candidates = chunkRoot.path("candidates");
                    if (!candidates.isArray() || candidates.isEmpty()) {
                        checkBlockReason(chunkRoot);
                        continue;
                    }

                    JsonNode parts = candidates.get(0).path("content").path("parts");
                    if (!parts.isArray()) {
                        continue;
                    }

                    for (JsonNode part : parts) {
                        collectedParts.add(part);
                        if (part.hasNonNull("functionCall")) {
                            GeminiFunctionCall call = parseFunctionCall(part.get("functionCall"));
                            if (call != null) {
                                calls.add(call);
                            }
                        } else if (part.hasNonNull("text") && !part.path("thought").asBoolean(false)) {
                            String delta = part.get("text").asText();
                            if (!delta.isEmpty()) {
                                textBuilder.append(delta);
                                if (onTextChunk != null) {
                                    onTextChunk.accept(delta);
                                }
                            }
                        }
                    }
                }
            }

            ObjectNode rawModelContent = objectMapper.createObjectNode();
            rawModelContent.put("role", "model");
            rawModelContent.set("parts", collectedParts);

            return new GeminiTurnResponse(textBuilder.toString().trim(), calls, rawModelContent);
        } catch (BadRequestException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new BadRequestException("AI response stream was interrupted.");
        } catch (Exception ex) {
            log.error("Unexpected failure streaming from Gemini API: {}", ex.getMessage(), ex);
            throw new BadRequestException("AI assistant is temporarily unavailable. Please try again.");
        }
    }

    private String resolveModelEndpoint(String actionSuffix) {
        if (!properties.enabled()) {
            throw new BadRequestException("AI assistant is currently disabled on the server.");
        }
        if (!StringUtils.hasText(properties.apiKey())) {
            throw new BadRequestException(
                    "Gemini API key is not configured. Set the GEMINI_API_KEY environment variable on the backend.");
        }

        String baseUrl = StringUtils.hasText(properties.baseUrl())
                ? properties.baseUrl().replaceAll("/+$", "")
                : "https://generativelanguage.googleapis.com/v1beta";
        String model = StringUtils.hasText(properties.model()) ? properties.model().trim() : "gemini-2.5-flash";
        return baseUrl + "/models/" + model + actionSuffix;
    }

    private BadRequestException translateHttpError(int statusCode, String body) {
        log.warn("Gemini API returned HTTP {}: {}", statusCode, body);
        if (statusCode == 401 || statusCode == 403) {
            return new BadRequestException("Gemini API authentication failed. Please check GEMINI_API_KEY.");
        }
        if (statusCode == 429) {
            return new BadRequestException("Gemini API rate limit reached. Please wait a moment and try again.");
        }
        return new BadRequestException("Failed to get response from Gemini API (" + statusCode + ").");
    }

    private ObjectNode buildRequestPayload(String systemInstruction,
                                           List<JsonNode> contents,
                                           List<JsonNode> functionDeclarations) {
        ObjectNode root = objectMapper.createObjectNode();

        if (StringUtils.hasText(systemInstruction)) {
            ObjectNode sysNode = root.putObject("systemInstruction");
            ArrayNode sysParts = sysNode.putArray("parts");
            sysParts.addObject().put("text", systemInstruction);
        }

        ArrayNode contentsArray = root.putArray("contents");
        for (JsonNode content : contents) {
            contentsArray.add(content);
        }

        if (functionDeclarations != null && !functionDeclarations.isEmpty()) {
            ArrayNode toolsArray = root.putArray("tools");
            ObjectNode toolWrapper = toolsArray.addObject();
            ArrayNode decls = toolWrapper.putArray("functionDeclarations");
            for (JsonNode decl : functionDeclarations) {
                decls.add(decl);
            }
        }

        ObjectNode generationConfig = root.putObject("generationConfig");
        generationConfig.put("temperature", 0.2);
        generationConfig.put("maxOutputTokens", 1200);

        return root;
    }

    private GeminiTurnResponse parseResponse(JsonNode root) {
        JsonNode candidates = root.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            checkBlockReason(root);
            throw new BadRequestException("Gemini did not return a candidate response.");
        }

        JsonNode content = candidates.get(0).path("content");
        JsonNode parts = content.path("parts");

        StringBuilder textBuilder = new StringBuilder();
        List<GeminiFunctionCall> calls = new ArrayList<>();

        if (parts.isArray()) {
            for (JsonNode part : parts) {
                if (part.hasNonNull("functionCall")) {
                    GeminiFunctionCall call = parseFunctionCall(part.get("functionCall"));
                    if (call != null) {
                        calls.add(call);
                    }
                } else if (part.hasNonNull("text") && !part.path("thought").asBoolean(false)) {
                    if (!textBuilder.isEmpty()) {
                        textBuilder.append('\n');
                    }
                    textBuilder.append(part.get("text").asText());
                }
            }
        }

        return new GeminiTurnResponse(textBuilder.toString().trim(), calls, content);
    }

    private void checkBlockReason(JsonNode root) {
        JsonNode blockReason = root.path("promptFeedback").path("blockReason");
        if (!blockReason.isMissingNode() && StringUtils.hasText(blockReason.asText())) {
            throw new BadRequestException("The AI request could not be processed (" + blockReason.asText() + ").");
        }
    }

    private GeminiFunctionCall parseFunctionCall(JsonNode fc) {
        String name = fc.path("name").asText();
        if (!StringUtils.hasText(name)) {
            return null;
        }
        JsonNode args = fc.has("args") ? fc.get("args") : objectMapper.createObjectNode();
        return new GeminiFunctionCall(name, args);
    }
}
