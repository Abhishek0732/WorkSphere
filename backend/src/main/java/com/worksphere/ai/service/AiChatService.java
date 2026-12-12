package com.worksphere.ai.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.worksphere.ai.client.GeminiClient;
import com.worksphere.ai.client.GeminiTurnResponse;
import com.worksphere.ai.client.GeminiTurnResponse.GeminiFunctionCall;
import com.worksphere.ai.config.GeminiProperties;
import com.worksphere.ai.dto.AiActionProposalDto;
import com.worksphere.ai.dto.AiChatMessageDto;
import com.worksphere.ai.dto.AiConversationDetailDto;
import com.worksphere.ai.dto.AiConversationSummaryDto;
import com.worksphere.ai.dto.AiExecuteActionRequest;
import com.worksphere.ai.dto.AiQueryRequest;
import com.worksphere.ai.dto.AiQueryResponse;
import com.worksphere.ai.dto.AiReferenceDto;
import com.worksphere.ai.dto.AiStatusResponse;
import com.worksphere.ai.dto.AiStoredMessageDto;
import com.worksphere.ai.entity.AiConversation;
import com.worksphere.ai.entity.AiMessage;
import com.worksphere.ai.repository.AiConversationRepository;
import com.worksphere.ai.repository.AiMessageRepository;
import com.worksphere.common.exception.BadRequestException;
import com.worksphere.common.exception.ResourceNotFoundException;
import com.worksphere.common.service.RateLimitService;
import com.worksphere.task.dto.CreateTaskRequest;
import com.worksphere.task.dto.TaskResponse;
import com.worksphere.task.dto.UpdateTaskStatusRequest;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.service.TaskService;
import com.worksphere.user.entity.User;
import com.worksphere.user.repository.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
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
            UUID conversationId,
            String question,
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

    @Autowired(required = false)
    private AiConversationRepository conversationRepository;

    @Autowired(required = false)
    private AiMessageRepository messageRepository;

    @Autowired(required = false)
    private RateLimitService rateLimitService;

    @Autowired(required = false)
    private TaskService taskService;

    private final Map<UUID, Deque<Long>> rateLimitWindows = new ConcurrentHashMap<>();

    public AiStatusResponse getStatus() {
        boolean configured = properties.enabled() && StringUtils.hasText(properties.apiKey());
        String model = StringUtils.hasText(properties.model()) ? properties.model().trim() : "gemini-2.5-flash";
        return new AiStatusResponse(properties.enabled(), configured, model);
    }

    @Transactional(readOnly = true)
    public List<AiConversationSummaryDto> listConversations(UUID currentUserId) {
        if (conversationRepository == null) {
            return List.of();
        }
        return conversationRepository
                .findAllByUserIdOrderByUpdatedAtDescCreatedAtDesc(currentUserId, PageRequest.of(0, 30))
                .stream()
                .map(c -> new AiConversationSummaryDto(
                        c.getId(),
                        c.getTitle(),
                        c.getWorkspaceId(),
                        c.getProjectId(),
                        c.getTaskId(),
                        c.getCreatedAt(),
                        c.getUpdatedAt()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public AiConversationDetailDto getConversation(UUID conversationId, UUID currentUserId) {
        if (conversationRepository == null || messageRepository == null) {
            throw new ResourceNotFoundException("Conversation history is not available");
        }
        AiConversation conversation = conversationRepository.findByIdAndUserId(conversationId, currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("AI conversation not found"));
        List<AiStoredMessageDto> messages = messageRepository
                .findAllByConversationIdOrderByCreatedAtAsc(conversation.getId())
                .stream()
                .map(m -> new AiStoredMessageDto(
                        m.getId(),
                        m.getRole(),
                        m.getContent(),
                        deserializeReferences(m.getReferencesJson()),
                        m.getCreatedAt()
                ))
                .toList();
        return new AiConversationDetailDto(
                conversation.getId(),
                conversation.getTitle(),
                conversation.getWorkspaceId(),
                conversation.getProjectId(),
                conversation.getTaskId(),
                conversation.getCreatedAt(),
                conversation.getUpdatedAt(),
                messages
        );
    }

    @Transactional
    public void deleteConversation(UUID conversationId, UUID currentUserId) {
        if (conversationRepository == null) {
            return;
        }
        AiConversation conversation = conversationRepository.findByIdAndUserId(conversationId, currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("AI conversation not found"));
        conversationRepository.delete(conversation);
    }

    @Transactional
    public Map<String, Object> executeProposedAction(AiExecuteActionRequest request, UUID currentUserId) {
        if (taskService == null) {
            throw new BadRequestException("Task service is unavailable");
        }
        Map<String, Object> payload = request.payload() != null ? request.payload() : Map.of();
        return switch (request.actionType().toUpperCase(Locale.ROOT)) {
            case "CREATE_TASK" -> {
                UUID projectId = parseUuidPayload(payload, "projectId", true);
                String title = stringPayload(payload, "title");
                if (!StringUtils.hasText(title)) {
                    throw new BadRequestException("Task title is required");
                }
                String description = stringPayload(payload, "description");
                TaskPriority priority = parsePriority(stringPayload(payload, "priority"));
                Instant dueDate = parseInstantFlexible(stringPayload(payload, "dueDate"));
                UUID assigneeId = parseUuidPayload(payload, "assigneeId", false);
                UUID stageId = parseUuidPayload(payload, "stageId", false);

                TaskResponse created = taskService.createTask(
                        projectId,
                        new CreateTaskRequest(title, description, priority, dueDate, assigneeId, stageId),
                        currentUserId
                );
                yield Map.of(
                        "actionType", "CREATE_TASK",
                        "message", "Created task " + (created.taskKey() != null ? created.taskKey() + ": " : "") + created.title(),
                        "task", created
                );
            }
            case "MOVE_TASK_STAGE" -> {
                UUID taskId = parseUuidPayload(payload, "taskId", true);
                UUID targetStageId = parseUuidPayload(payload, "targetStageId", true);
                String targetStageName = stringPayload(payload, "targetStageName");
                TaskResponse updated = taskService.updateStatus(
                        taskId,
                        new UpdateTaskStatusRequest(targetStageId, targetStageName, null),
                        currentUserId
                );
                yield Map.of(
                        "actionType", "MOVE_TASK_STAGE",
                        "message", "Moved \"" + updated.title() + "\" to " + updated.status(),
                        "task", updated
                );
            }
            default -> throw new BadRequestException("Unsupported AI action: " + request.actionType());
        };
    }

    public PreparedQueryContext prepareQuery(AiQueryRequest request, UUID currentUserId) {
        enforceRateLimit(currentUserId);

        User user = userRepository.findById(currentUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        UUID resolvedConversationId = ensureConversationStarted(request, user);
        String systemInstruction = buildSystemInstruction(user, request);
        List<JsonNode> contents = buildInitialContents(request);
        List<JsonNode> toolDeclarations = aiTools.getToolDeclarations();
        return new PreparedQueryContext(
                currentUserId,
                resolvedConversationId,
                request.question().trim(),
                systemInstruction,
                contents,
                toolDeclarations
        );
    }

    public AiQueryResponse query(AiQueryRequest request, UUID currentUserId) {
        PreparedQueryContext context = prepareQuery(request, currentUserId);
        AiQueryResponse response = runToolLoop(context, null);
        persistAssistantResponse(context.conversationId(), context.question(), response);
        return response;
    }

    public void executeStream(PreparedQueryContext context, AiStreamCallbacks callbacks) {
        callbacks.onStatus("Checking your WorkSphere data...");
        AiQueryResponse response = runToolLoop(context, callbacks);
        persistAssistantResponse(context.conversationId(), context.question(), response);
        callbacks.onDone(response);
    }

    private AiQueryResponse runToolLoop(PreparedQueryContext context, AiStreamCallbacks callbacks) {
        int maxRounds = properties.maxToolRounds() > 0 ? properties.maxToolRounds() : 5;
        Map<String, AiReferenceDto> refs = new LinkedHashMap<>();
        Set<String> toolsUsed = new LinkedHashSet<>();
        List<AiActionProposalDto> proposedActions = new ArrayList<>();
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
                return new AiQueryResponse(
                        answer,
                        List.copyOf(refs.values()),
                        List.copyOf(toolsUsed),
                        context.conversationId(),
                        List.copyOf(proposedActions)
                );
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
                Object result = call.name().startsWith("propose_")
                        ? aiTools.executeProposalTool(call.name(), call.args(), context.userId(), proposedActions)
                        : aiTools.executeTool(call.name(), call.args(), context.userId(), refs);
                appendFunctionResponse(parts, call.name(), result);
            }

            contents.add(functionResponseTurn);
        }

        if (callbacks != null) {
            callbacks.onToken(FALLBACK_TOOL_LIMIT_ANSWER);
        }
        return new AiQueryResponse(
                FALLBACK_TOOL_LIMIT_ANSWER,
                List.copyOf(refs.values()),
                List.copyOf(toolsUsed),
                context.conversationId(),
                List.copyOf(proposedActions)
        );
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
            case "propose_create_task" -> "Preparing task creation preview...";
            case "propose_move_task_stage" -> "Preparing stage move preview...";
            default -> "Gathering details...";
        };
    }

    private void enforceRateLimit(UUID userId) {
        String message = "Too many AI requests. Please wait a moment before asking again.";
        if (rateLimitService != null) {
            rateLimitService.enforce(
                    "ai:query:" + userId,
                    MAX_REQUESTS_PER_MINUTE,
                    Duration.ofMillis(RATE_LIMIT_WINDOW_MS),
                    message
            );
            return;
        }
        long now = System.currentTimeMillis();
        Deque<Long> timestamps = rateLimitWindows.computeIfAbsent(userId, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && now - timestamps.peekFirst() > RATE_LIMIT_WINDOW_MS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= MAX_REQUESTS_PER_MINUTE) {
                throw new BadRequestException(message);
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
                - For write requests (creating a task or moving a task stage), ALWAYS use propose_create_task or propose_move_task_stage to create a confirmation preview for the user instead of claiming you changed the board directly.
                """);
        return sb.toString();
    }

    private UUID ensureConversationStarted(AiQueryRequest request, User user) {
        if (conversationRepository == null) {
            return null;
        }
        if (request.conversationId() != null) {
            return conversationRepository.findByIdAndUserId(request.conversationId(), user.getId())
                    .map(AiConversation::getId)
                    .orElseGet(() -> createNewConversation(request, user));
        }
        return createNewConversation(request, user);
    }

    private UUID createNewConversation(AiQueryRequest request, User user) {
        String rawQuestion = request.question().trim();
        String title = rawQuestion.length() > 80 ? rawQuestion.substring(0, 77) + "..." : rawQuestion;
        AiConversation saved = conversationRepository.save(AiConversation.builder()
                .user(user)
                .workspaceId(request.workspaceId())
                .projectId(request.projectId())
                .taskId(request.taskId())
                .title(title)
                .build());
        return saved.getId();
    }

    private void persistAssistantResponse(UUID conversationId, String question, AiQueryResponse response) {
        if (conversationId == null || conversationRepository == null || messageRepository == null) {
            return;
        }
        conversationRepository.findById(conversationId).ifPresent(conversation -> {
            messageRepository.save(AiMessage.builder()
                    .conversation(conversation)
                    .role("user")
                    .content(question)
                    .build());
            messageRepository.save(AiMessage.builder()
                    .conversation(conversation)
                    .role("assistant")
                    .content(response.answer())
                    .referencesJson(serializeReferences(response.references()))
                    .build());
            conversation.setUpdatedAt(Instant.now());
            conversationRepository.save(conversation);
        });
    }

    private String serializeReferences(List<AiReferenceDto> refs) {
        if (refs == null || refs.isEmpty()) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(refs);
        } catch (Exception ex) {
            return null;
        }
    }

    private List<AiReferenceDto> deserializeReferences(String json) {
        if (!StringUtils.hasText(json)) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<AiReferenceDto>>() {});
        } catch (Exception ex) {
            return List.of();
        }
    }

    private UUID parseUuidPayload(Map<String, Object> payload, String key, boolean required) {
        String raw = stringPayload(payload, key);
        if (!StringUtils.hasText(raw)) {
            if (required) {
                throw new BadRequestException("Missing required field: " + key);
            }
            return null;
        }
        try {
            return UUID.fromString(raw);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Invalid UUID for field: " + key);
        }
    }

    private String stringPayload(Map<String, Object> payload, String key) {
        Object val = payload.get(key);
        if (val == null) {
            return null;
        }
        String str = String.valueOf(val).trim();
        return str.isEmpty() ? null : str;
    }

    private TaskPriority parsePriority(String raw) {
        if (!StringUtils.hasText(raw)) {
            return TaskPriority.MEDIUM;
        }
        try {
            return TaskPriority.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return TaskPriority.MEDIUM;
        }
    }

    private Instant parseInstantFlexible(String raw) {
        if (!StringUtils.hasText(raw)) {
            return null;
        }
        try {
            return Instant.parse(raw);
        } catch (Exception ignored) {
            try {
                return LocalDate.parse(raw).atTime(18, 0).toInstant(ZoneOffset.UTC);
            } catch (Exception ex) {
                return null;
            }
        }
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
