package com.worksphere.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.worksphere.ai.client.GeminiClient;
import com.worksphere.ai.client.GeminiTurnResponse;
import com.worksphere.ai.client.GeminiTurnResponse.GeminiFunctionCall;
import com.worksphere.ai.config.GeminiProperties;
import com.worksphere.ai.dto.AiActionProposalDto;
import com.worksphere.ai.dto.AiQueryRequest;
import com.worksphere.ai.dto.AiQueryResponse;
import com.worksphere.ai.dto.AiReferenceDto;
import com.worksphere.ai.dto.AiStatusResponse;
import com.worksphere.ai.service.AiChatService.AiStreamCallbacks;
import com.worksphere.ai.service.AiChatService.PreparedQueryContext;
import com.worksphere.user.entity.User;
import com.worksphere.user.enums.Role;
import com.worksphere.user.enums.UserStatus;
import com.worksphere.user.repository.UserRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AiChatServiceTest {

    @Mock
    private GeminiClient geminiClient;

    @Mock
    private WorkSphereAiTools aiTools;

    @Mock
    private UserRepository userRepository;

    private ObjectMapper objectMapper;
    private AiChatService aiChatService;
    private UUID userId;
    private User user;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        GeminiProperties props = new GeminiProperties(
                true,
                "test-api-key",
                "gemini-2.5-flash",
                "https://generativelanguage.googleapis.com/v1beta",
                5,
                5000
        );
        aiChatService = new AiChatService(geminiClient, props, aiTools, userRepository, objectMapper);

        userId = UUID.randomUUID();
        user = User.builder()
                .id(userId)
                .name("Abhishek")
                .email("abhishek@worksphere.io")
                .role(Role.PROJECT_MANAGER)
                .status(UserStatus.ACTIVE)
                .build();
    }

    @Test
    void getStatus_reflectsEnabledAndConfiguredKey() {
        AiStatusResponse status = aiChatService.getStatus();

        assertThat(status.enabled()).isTrue();
        assertThat(status.configured()).isTrue();
        assertThat(status.model()).isEqualTo("gemini-2.5-flash");
    }

    @Test
    void query_executesToolCallLoopAndCollectsReferences() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(aiTools.getToolDeclarations()).thenReturn(List.of(objectMapper.createObjectNode().put("name", "query_tasks")));

        ObjectNode callArgs = objectMapper.createObjectNode().put("overdueOnly", true);
        ObjectNode modelTurn = objectMapper.createObjectNode().put("role", "model");
        modelTurn.putArray("parts").addObject().putObject("functionCall").put("name", "query_tasks");

        when(geminiClient.generateContent(anyString(), anyList(), anyList()))
                .thenReturn(new GeminiTurnResponse("", List.of(new GeminiFunctionCall("query_tasks", callArgs)), modelTurn))
                .thenReturn(new GeminiTurnResponse("You have **1 overdue task**: Fix CORS proxy.", List.of(), null));

        UUID taskId = UUID.randomUUID();
        UUID projectId = UUID.randomUUID();
        doAnswer(inv -> {
            @SuppressWarnings("unchecked")
            Map<String, AiReferenceDto> refs = inv.getArgument(3);
            refs.put("TASK:" + taskId, new AiReferenceDto(
                    "TASK",
                    taskId.toString(),
                    "Fix CORS proxy",
                    "WorkSphere • In Progress • HIGH",
                    "/projects/" + projectId + "/tasks/" + taskId
            ));
            return Map.of("totalMatchingTasks", 1);
        }).when(aiTools).executeTool(eq("query_tasks"), any(JsonNode.class), eq(userId), any());

        AiQueryResponse response = aiChatService.query(
                new AiQueryRequest("What tasks are overdue?", null, projectId, null, List.of()),
                userId
        );

        assertThat(response.answer()).contains("Fix CORS proxy");
        assertThat(response.toolsUsed()).containsExactly("query_tasks");
        assertThat(response.references()).hasSize(1);
        assertThat(response.references().get(0).url()).isEqualTo("/projects/" + projectId + "/tasks/" + taskId);
        verify(geminiClient, times(2)).generateContent(anyString(), anyList(), anyList());
    }

    @Test
    void sanitizeForPrompt_stripsEmbeddedBase64Images() {
        String raw = "Please check this screenshot:\n![screenshot](data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==)\nThanks!";
        String sanitized = WorkSphereAiTools.sanitizeForPrompt(raw, 500);

        assertThat(sanitized).contains("[attached image: screenshot]");
        assertThat(sanitized).doesNotContain("base64,");
        assertThat(sanitized).contains("Thanks!");
    }

    @Test
    void executeStream_emitsStatusChunksAndDoneEventsInOrder() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(aiTools.getToolDeclarations()).thenReturn(List.of(objectMapper.createObjectNode().put("name", "query_tasks")));

        ObjectNode callArgs = objectMapper.createObjectNode().put("assignedToMe", true);
        ObjectNode modelTurn = objectMapper.createObjectNode().put("role", "model");
        modelTurn.putArray("parts").addObject().putObject("functionCall").put("name", "query_tasks");

        when(geminiClient.streamGenerateContent(anyString(), anyList(), anyList(), any()))
                .thenAnswer(inv -> new GeminiTurnResponse("", List.of(new GeminiFunctionCall("query_tasks", callArgs)), modelTurn))
                .thenAnswer(inv -> {
                    @SuppressWarnings("unchecked")
                    Consumer<String> onChunk = inv.getArgument(3);
                    onChunk.accept("Here is ");
                    onChunk.accept("your summary.");
                    return new GeminiTurnResponse("Here is your summary.", List.of(), null);
                });

        when(aiTools.executeTool(eq("query_tasks"), any(JsonNode.class), eq(userId), any()))
                .thenReturn(Map.of("totalMatchingTasks", 0));

        List<String> statuses = new ArrayList<>();
        StringBuilder streamedText = new StringBuilder();
        List<AiQueryResponse> completed = new ArrayList<>();

        PreparedQueryContext context = aiChatService.prepareQuery(
                new AiQueryRequest("What is assigned to me?", null, null, null, List.of()),
                userId
        );
        aiChatService.executeStream(context, new AiStreamCallbacks() {
            @Override
            public void onStatus(String message) {
                statuses.add(message);
            }

            @Override
            public void onToken(String textChunk) {
                streamedText.append(textChunk);
            }

            @Override
            public void onDone(AiQueryResponse response) {
                completed.add(response);
            }
        });

        assertThat(statuses).contains("Checking your WorkSphere data...", "Searching tasks...");
        assertThat(streamedText.toString()).isEqualTo("Here is your summary.");
        assertThat(completed).hasSize(1);
        assertThat(completed.get(0).toolsUsed()).containsExactly("query_tasks");
    }

    @Test
    void query_collectsProposedActionsWithoutMutatingStateDirectly() {
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(aiTools.getToolDeclarations()).thenReturn(List.of(objectMapper.createObjectNode().put("name", "propose_create_task")));

        ObjectNode callArgs = objectMapper.createObjectNode()
                .put("projectId", UUID.randomUUID().toString())
                .put("title", "Write release notes");
        ObjectNode modelTurn = objectMapper.createObjectNode().put("role", "model");
        modelTurn.putArray("parts").addObject().putObject("functionCall").put("name", "propose_create_task");

        when(geminiClient.generateContent(anyString(), anyList(), anyList()))
                .thenReturn(new GeminiTurnResponse("", List.of(new GeminiFunctionCall("propose_create_task", callArgs)), modelTurn))
                .thenReturn(new GeminiTurnResponse("Please confirm below to create the task.", List.of(), null));

        doAnswer(inv -> {
            @SuppressWarnings("unchecked")
            List<AiActionProposalDto> actions = inv.getArgument(3);
            actions.add(new AiActionProposalDto("CREATE_TASK", "Create task \"Write release notes\"", Map.of("title", "Write release notes")));
            return Map.of("status", "PROPOSED_AWAITING_USER_CONFIRMATION");
        }).when(aiTools).executeProposalTool(eq("propose_create_task"), any(JsonNode.class), eq(userId), any());

        AiQueryResponse response = aiChatService.query(
                new AiQueryRequest("Create a task called Write release notes", null, null, null, List.of()),
                userId
        );

        assertThat(response.proposedActions()).hasSize(1);
        assertThat(response.proposedActions().get(0).actionType()).isEqualTo("CREATE_TASK");
        assertThat(response.proposedActions().get(0).summary()).contains("Write release notes");
    }
}
