package com.worksphere.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.worksphere.ai.client.GeminiClient;
import com.worksphere.ai.client.GeminiTurnResponse;
import com.worksphere.ai.client.GeminiTurnResponse.GeminiFunctionCall;
import com.worksphere.ai.config.GeminiProperties;
import com.worksphere.ai.dto.AiChatMessageDto;
import com.worksphere.ai.dto.AiQueryRequest;
import com.worksphere.ai.dto.AiQueryResponse;
import com.worksphere.ai.dto.AiReferenceDto;
import com.worksphere.ai.dto.AiStatusResponse;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.user.entity.User;
import com.worksphere.user.repository.UserRepository;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * Orchestrates multi-turn Gemini function calling and SSE streaming over tenant-scoped WorkSphere read tools.
 */
@Service
@RequiredArgsConstructor
public class AiChatService {

    private static final int MAX_REQUESTS_PER_MINUTE = 20;
    private static final long RATE_LIMIT_WINDOW_MS = 60_000L;
    private static final String FALLBACK_EMPTY_ANSWER =
            "I couldn't find enough information to answer that. Try mentioning a specific project or workspace.";
    private static final String FALLBACK_TOOL_LIMIT_ANSWER =
            "I reached the lookup limit while gathering details for your question. Please ask a more specific question about one project or task.";

    public interface AiStreamCallbacks {
        void onStatus(String message);

        void onToken(String textChunk);

        void onDone(AiQueryResponse response);
    }

    public record PreparedQueryContext(
            UUID userId,
            String systemInstruction,
            List<JsonNode> contents,
            List<JsonNode> toolDeclarations
    ) {
    }

    private final GeminiClient geminiClient;
    private final GeminiProperties properties;
    private final WorkSphereAiTools aiTools;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    private final Map<UUID, Deque<Long>> rateLimitWindows = new ConcurrentHashMap<>();

    public AiStatusResponse getStatus() {
        boolean configured = properties.enabled() && StringUtils.hasText(properties.apiKey());
        String model = StringUtils.hasText(properties.model()) ? properties.model().trim() : "gemini-2.5-flash";
        return new AiStatusResponse(properties.enabled(), configured, model);
    }

    public PreparedQueryContext prepareQuery(AiQueryRequest request, UUID currentUserId) {
        enforceRateLimit(currentUserId);

        User user = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        String systemInstruction = buildSystemInstruction(user, request);
        List<JsonNode> contents = buildInitialContents(request);
        List<JsonNode> toolDeclarations = aiTools.getToolDeclarations();
        return new PreparedQueryContext(currentUserId, systemInstruction, contents, toolDeclarations);
    }

    public AiQueryResponse query(AiQueryRequest request, UUID currentUserId) {
        PreparedQueryContext context = prepareQuery(request, currentUserId);
        return runToolLoop(context, null);
    }

    public void executeStream(PreparedQueryContext context, AiStreamCallbacks callbacks) {
        callbacks.onStatus("Checking your WorkSphere data...");
        AiQueryResponse response = runToolLoop(context, callbacks);
        callbacks.onDone(response);
    }

    private AiQueryResponse runToolLoop(PreparedQueryContext context, AiStreamCallbacks callbacks) {
        int maxRounds = properties.maxToolRounds() > 0 ? properties.maxToolRounds() : 5;
        Map<String, AiReferenceDto> refs = new LinkedHashMap<>();
        Set<String> toolsUsed = new LinkedHashSet<>();
        List<JsonNode> contents = context.contents();

        for (int round = 0; round < maxRounds; round++) {
            GeminiTurnResponse turn = callbacks != null
                    ? geminiClient.streamGenerateContent(
                            context.systemInstruction(),
                            contents,
                            context.toolDeclarations(),
                            createTokenForwarder(callbacks))
                    : geminiClient.generateContent(
                            context.systemInstruction(),
                            contents,
                            context.toolDeclarations());

            List<GeminiFunctionCall> calls = turn.functionCalls();
            if (calls == null || calls.isEmpty()) {
                String answer = StringUtils.hasText(turn.text()) ? turn.text() : FALLBACK_EMPTY_ANSWER;
                if (callbacks != null && !StringUtils.hasText(turn.text())) {
                    callbacks.onToken(answer);
                }
                return new AiQueryResponse(answer, List.copyOf(refs.values()), List.copyOf(toolsUsed));
            }

            if (turn.rawModelContent() != null && !turn.rawModelContent().isMissingNode()) {
                contents.add(turn.rawModelContent());
            }

            ObjectNode functionResponseTurn = objectMapper.createObjectNode();
            functionResponseTurn.put("role", "user");
            ArrayNode parts = functionResponseTurn.putArray("parts");

            for (GeminiFunctionCall call : calls) {
                toolsUsed.add(call.name());
                if (callbacks != null) {
                    callbacks.onStatus(formatToolStatus(call.name()));
                }
                Object result = aiTools.executeTool(call.name(), call.args(), context.userId(), refs);
                appendFunctionResponse(parts, call.name(), result);
            }

            contents.add(functionResponseTurn);
        }

        if (callbacks != null) {
            callbacks.onToken(FALLBACK_TOOL_LIMIT_ANSWER);
        }
        return new AiQueryResponse(FALLBACK_TOOL_LIMIT_ANSWER, List.copyOf(refs.values()), List.copyOf(toolsUsed));
    }

    private Consumer<String> createTokenForwarder(AiStreamCallbacks callbacks) {
        return callbacks::onToken;
    }

    private void appendFunctionResponse(ArrayNode parts, String name, Object result) {
        ObjectNode responsePart = parts.addObject().putObject("functionResponse");
        responsePart.put("name", name);
        ObjectNode responsePayload = responsePart.putObject("response");
        responsePayload.set("result", objectMapper.valueToTree(result));
    }

    private String formatToolStatus(String toolName) {
        return switch (toolName) {
            case "list_my_workspaces" -> "Checking your workspaces...";
            case "list_workspace_projects" -> "Scanning workspace projects...";
            case "list_workspace_members" -> "Checking team members...";
            case "get_project_board" -> "Inspecting project board & stages...";
            case "query_tasks" -> "Searching tasks...";
            case "get_task_details" -> "Reading task details & comments...";
            case "get_workspace_analytics", "get_project_analytics" -> "Calculating analytics metrics...";
            case "get_workspace_activity" -> "Reviewing recent workspace activity...";
            default -> "Gathering details...";
        };
    }

    private void enforceRateLimit(UUID userId) {
        long now = System.currentTimeMillis();
        Deque<Long> timestamps = rateLimitWindows.computeIfAbsent(userId, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && now - timestamps.peekFirst() > RATE_LIMIT_WINDOW_MS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= MAX_REQUESTS_PER_MINUTE) {
                throw new BadRequestException("Too many AI requests. Please wait a moment before asking again.");
            }
            timestamps.addLast(now);
        }
    }

    private String buildSystemInstruction(User user, AiQueryRequest request) {
        String todayUtc = DateTimeFormatter.ISO_LOCAL_DATE.withZone(ZoneOffset.UTC).format(Instant.now());
        StringBuilder sb = new StringBuilder();
        sb.append("You are WorkSphere AI, a helpful project and task assistant inside the WorkSphere SaaS app.\n");
        sb.append("Current UTC date: ").append(todayUtc).append('\n');
        sb.append("Authenticated user: ").append(user.getName())
                .append(" (id=").append(user.getId())
                .append(", role=").append(user.getRole().name()).append(")\n");

        if (request.workspaceId() != null || request.projectId() != null || request.taskId() != null) {
            sb.append("Active UI context: ");
            if (request.workspaceId() != null) sb.append("workspaceId=").append(request.workspaceId()).append(' ');
            if (request.projectId() != null) sb.append("projectId=").append(request.projectId()).append(' ');
            if (request.taskId() != null) sb.append("taskId=").append(request.taskId()).append(' ');
            sb.append('\n');
        }

        sb.append("""
                Guidelines:
                - Always use the provided tools to inspect the user's actual workspaces, projects, stages, tasks, comments, and analytics before answering.
                - If active UI context IDs are present and the user says "this project", "this task", or "here", prioritize those IDs first.
                - Never invent tasks, projects, members, dates, or counts that were not returned by a tool.
                - Present answers concisely using clear Markdown bullet points, bold key titles/statuses, and readable dates.
                - Do not expose raw UUIDs unless the user specifically asks for an ID.
                - You are strictly read-only; if asked to create/edit/delete data, politely tell the user to perform that action in the UI.
                """);
        return sb.toString();
    }

    private List<JsonNode> buildInitialContents(AiQueryRequest request) {
        List<JsonNode> contents = new ArrayList<>();
        if (request.history() != null) {
            for (AiChatMessageDto msg : request.history()) {
                if (msg == null || !StringUtils.hasText(msg.content())) {
                    continue;
                }
                String geminiRole = "assistant".equalsIgnoreCase(msg.role()) || "model".equalsIgnoreCase(msg.role())
                        ? "model"
                        : "user";
                contents.add(buildTextTurn(geminiRole, msg.content().trim()));
            }
        }
        contents.add(buildTextTurn("user", request.question().trim()));
        return contents;
    }

    private ObjectNode buildTextTurn(String role, String text) {
        ObjectNode node = objectMapper.createObjectNode();
        node.put("role", role);
        node.putArray("parts").addObject().put("text", text);
        return node;
    }
}
