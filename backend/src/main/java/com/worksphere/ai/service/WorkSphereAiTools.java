package com.worksphere.ai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.worksphere.activity.service.ActivityLogService;
import com.worksphere.ai.dto.AiActionProposalDto;
import com.worksphere.ai.dto.AiReferenceDto;
import com.worksphere.analytics.service.AnalyticsService;
import com.worksphere.comment.dto.CommentResponse;
import com.worksphere.comment.service.CommentService;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.project.dto.ProjectResponse;
import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.project.service.ProjectService;
import com.worksphere.stage.dto.StageResponse;
import com.worksphere.stage.service.StageService;
import com.worksphere.task.dto.TaskResponse;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.mapper.TaskMapper;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.task.service.TaskService;
import com.worksphere.workspace.dto.WorkspaceMemberResponse;
import com.worksphere.workspace.dto.WorkspaceResponse;
import com.worksphere.workspace.service.WorkspaceService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

/**
 * Exposes read-only, tenant-isolated WorkSphere query tools for Gemini function calling.
 */
@Service
@RequiredArgsConstructor
public class WorkSphereAiTools {

    private static final int MAX_LIST_RESULTS = 25;
    private static final int MAX_TEXT_PREVIEW = 500;
    private static final Pattern BASE64_IMAGE_PATTERN =
            Pattern.compile("!\\[([^\\]]*)\\]\\(data:image/[^)]+\\)");

    private final ObjectMapper objectMapper;
    private final WorkspaceService workspaceService;
    private final ProjectService projectService;
    private final StageService stageService;
    private final TaskService taskService;
    private final TaskRepository taskRepository;
    private final TaskMapper taskMapper;
    private final CommentService commentService;
    private final AnalyticsService analyticsService;
    private final ActivityLogService activityLogService;

    /**
     * Builds the Gemini functionDeclarations list describing all supported read-only tools.
     */
    public List<JsonNode> getToolDeclarations() {
        List<JsonNode> tools = new ArrayList<>();

        tools.add(createTool(
                "list_my_workspaces",
                "List active workspaces that the current user belongs to.",
                Map.of(),
                List.of()
        ));

        tools.add(createTool(
                "list_workspace_projects",
                "List projects inside a specific workspace, optionally filtered by status, search query, or project lead userId.",
                Map.of(
                        "workspaceId", prop("STRING", "UUID of the workspace"),
                        "status", prop("STRING", "Optional project status: PLANNED, IN_PROGRESS, ON_HOLD, COMPLETED, ARCHIVED"),
                        "search", prop("STRING", "Optional name/description search keyword"),
                        "managerId", prop("STRING", "Optional project lead user UUID")
                ),
                List.of("workspaceId")
        ));

        tools.add(createTool(
                "list_workspace_members",
                "List team members in a workspace with their names, emails, and workspace roles.",
                Map.of("workspaceId", prop("STRING", "UUID of the workspace")),
                List.of("workspaceId")
        ));

        tools.add(createTool(
                "get_project_board",
                "Get a project's overview, workflow stages (columns), and up to 30 tasks on its Kanban board.",
                Map.of("projectId", prop("STRING", "UUID of the project")),
                List.of("projectId")
        ));

        tools.add(createTool(
                "query_tasks",
                "Search and filter tasks across workspaces and projects the current user belongs to.",
                Map.of(
                        "workspaceId", prop("STRING", "Optional workspace UUID filter"),
                        "projectId", prop("STRING", "Optional project UUID filter"),
                        "assignedToMe", prop("BOOLEAN", "Set true to filter only tasks assigned to the current user"),
                        "assigneeId", prop("STRING", "Optional specific assignee user UUID"),
                        "status", prop("STRING", "Optional stage/status name (case-insensitive)"),
                        "priority", prop("STRING", "Optional priority: LOW, MEDIUM, HIGH, URGENT"),
                        "overdueOnly", prop("BOOLEAN", "Set true to return only incomplete tasks past their due date"),
                        "search", prop("STRING", "Optional keyword matching title, description, or project name")
                ),
                List.of()
        ));

        tools.add(createTool(
                "get_task_details",
                "Get detailed information for a specific task including its description, stage, assignee, and recent comments.",
                Map.of("taskId", prop("STRING", "UUID of the task")),
                List.of("taskId")
        ));

        tools.add(createTool(
                "get_workspace_analytics",
                "Get workspace analytics metrics including project count, member count, completed/overdue task counts, and completion rate.",
                Map.of("workspaceId", prop("STRING", "UUID of the workspace")),
                List.of("workspaceId")
        ));

        tools.add(createTool(
                "get_project_analytics",
                "Get project analytics including task counts by stage and priority, overdue count, and completion rate.",
                Map.of("projectId", prop("STRING", "UUID of the project")),
                List.of("projectId")
        ));

        tools.add(createTool(
                "get_workspace_activity",
                "Get recent activity log events for a workspace.",
                Map.of("workspaceId", prop("STRING", "UUID of the workspace")),
                List.of("workspaceId")
        ));

        tools.add(createTool(
                "propose_create_task",
                "Propose creating a new task for explicit user confirmation. Does NOT write immediately; returns a confirmation card payload.",
                Map.of(
                        "projectId", prop("STRING", "UUID of the target project"),
                        "title", prop("STRING", "Short clear task title (2-200 chars)"),
                        "description", prop("STRING", "Optional task description"),
                        "priority", prop("STRING", "Optional priority: LOW, MEDIUM, HIGH, URGENT"),
                        "stageName", prop("STRING", "Optional stage name in that project (defaults to first stage)"),
                        "assigneeId", prop("STRING", "Optional assignee user UUID"),
                        "dueDate", prop("STRING", "Optional due date ISO-8601 string e.g. 2026-12-20T18:00:00Z")
                ),
                List.of("projectId", "title")
        ));

        tools.add(createTool(
                "propose_move_task_stage",
                "Propose moving an existing task to another stage for explicit user confirmation. Does NOT write immediately.",
                Map.of(
                        "taskId", prop("STRING", "UUID of the task"),
                        "targetStageName", prop("STRING", "Name of the destination stage in the task's project")
                ),
                List.of("taskId", "targetStageName")
        ));

        return tools;
    }

    /**
     * Validates and builds a pending confirmation proposal without modifying database state.
     */
    @Transactional(readOnly = true)
    public Object executeProposalTool(String name,
                                      JsonNode args,
                                      UUID currentUserId,
                                      List<AiActionProposalDto> collectedActions) {
        try {
            return switch (name) {
                case "propose_create_task" -> runProposeCreateTask(args, currentUserId, collectedActions);
                case "propose_move_task_stage" -> runProposeMoveTaskStage(args, currentUserId, collectedActions);
                default -> Map.of("error", "Unknown proposal tool: " + name);
            };
        } catch (Exception ex) {
            return Map.of("error", ex.getMessage() != null ? ex.getMessage() : "Unable to build action proposal");
        }
    }

    private Object runProposeCreateTask(JsonNode args,
                                        UUID currentUserId,
                                        List<AiActionProposalDto> collectedActions) {
        UUID projectId = requireUuid(args, "projectId");
        String title = textOrNull(args, "title");
        if (!StringUtils.hasText(title) || title.length() < 2) {
            return Map.of("error", "Task title must be at least 2 characters");
        }
        ProjectResponse project = projectService.getProject(projectId, currentUserId);
        List<StageResponse> stages = stageService.listProjectStages(projectId, currentUserId);
        String requestedStage = textOrNull(args, "stageName");
        StageResponse matchedStage = stages.stream()
                .filter(s -> requestedStage != null && s.name().equalsIgnoreCase(requestedStage))
                .findFirst()
                .orElse(stages.isEmpty() ? null : stages.get(0));

        TaskPriority priority = parseEnum(textOrNull(args, "priority"), TaskPriority.class);
        if (priority == null) {
            priority = TaskPriority.MEDIUM;
        }
        String description = textOrNull(args, "description");
        UUID assigneeId = uuidOrNull(args, "assigneeId");
        String assigneeName = null;
        if (assigneeId != null) {
            PagedResponse<?> members = workspaceService.listMembers(project.workspaceId(), currentUserId, PageRequest.of(0, 100));
            for (Object item : members.content()) {
                if (item instanceof WorkspaceMemberResponse member && assigneeId.equals(member.userId())) {
                    assigneeName = member.name();
                    break;
                }
            }
            if (assigneeName == null) {
                assigneeId = null;
            }
        }
        String dueDateRaw = textOrNull(args, "dueDate");

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("projectId", projectId.toString());
        payload.put("projectName", project.name());
        payload.put("title", title);
        if (description != null) payload.put("description", description);
        payload.put("priority", priority.name());
        if (matchedStage != null) {
            payload.put("stageId", matchedStage.id().toString());
            payload.put("stageName", matchedStage.name());
        }
        if (assigneeId != null) {
            payload.put("assigneeId", assigneeId.toString());
            payload.put("assigneeName", assigneeName);
        }
        if (dueDateRaw != null) {
            payload.put("dueDate", dueDateRaw);
        }

        String summary = "Create task \"" + title + "\" in " + project.name()
                + (matchedStage != null ? " (" + matchedStage.name() + ")" : "");
        AiActionProposalDto proposal = new AiActionProposalDto("CREATE_TASK", summary, payload);
        if (collectedActions != null) {
            collectedActions.add(proposal);
        }
        return Map.of("status", "PROPOSED_AWAITING_USER_CONFIRMATION", "proposal", proposal);
    }

    private Object runProposeMoveTaskStage(JsonNode args,
                                           UUID currentUserId,
                                           List<AiActionProposalDto> collectedActions) {
        UUID taskId = requireUuid(args, "taskId");
        String targetStageName = textOrNull(args, "targetStageName");
        if (!StringUtils.hasText(targetStageName)) {
            return Map.of("error", "targetStageName is required");
        }
        TaskResponse task = taskService.getTask(taskId, currentUserId);
        List<StageResponse> stages = stageService.listProjectStages(task.projectId(), currentUserId);
        StageResponse targetStage = stages.stream()
                .filter(s -> s.name().equalsIgnoreCase(targetStageName))
                .findFirst()
                .orElse(null);
        if (targetStage == null) {
            List<String> validNames = stages.stream().map(StageResponse::name).toList();
            return Map.of("error", "Stage not found. Available stages: " + String.join(", ", validNames));
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("taskId", task.id().toString());
        if (task.taskKey() != null) payload.put("taskKey", task.taskKey());
        payload.put("taskTitle", task.title());
        payload.put("projectId", task.projectId().toString());
        payload.put("fromStage", task.status());
        payload.put("targetStageId", targetStage.id().toString());
        payload.put("targetStageName", targetStage.name());

        String summary = "Move \"" + task.title() + "\" from " + task.status() + " -> " + targetStage.name();
        AiActionProposalDto proposal = new AiActionProposalDto("MOVE_TASK_STAGE", summary, payload);
        if (collectedActions != null) {
            collectedActions.add(proposal);
        }
        return Map.of("status", "PROPOSED_AWAITING_USER_CONFIRMATION", "proposal", proposal);
    }

    /**
     * Executes a single Gemini tool call strictly scoped to the authenticated user's permissions.
     */
    @Transactional(readOnly = true)
    public Object executeTool(String name,
                              JsonNode args,
                              UUID currentUserId,
                              Map<String, AiReferenceDto> collectedRefs) {
        try {
            return switch (name) {
                case "list_my_workspaces" -> runListMyWorkspaces(currentUserId, collectedRefs);
                case "list_workspace_projects" -> runListWorkspaceProjects(args, currentUserId, collectedRefs);
                case "list_workspace_members" -> runListWorkspaceMembers(args, currentUserId);
                case "get_project_board" -> runGetProjectBoard(args, currentUserId, collectedRefs);
                case "query_tasks" -> runQueryTasks(args, currentUserId, collectedRefs);
                case "get_task_details" -> runGetTaskDetails(args, currentUserId, collectedRefs);
                case "get_workspace_analytics" -> analyticsService.getWorkspaceAnalytics(
                        requireUuid(args, "workspaceId"), currentUserId);
                case "get_project_analytics" -> analyticsService.getProjectAnalytics(
                        requireUuid(args, "projectId"), currentUserId);
                case "get_workspace_activity" -> activityLogService.listWorkspaceActivities(
                        requireUuid(args, "workspaceId"),
                        currentUserId,
                        PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "createdAt")));
                default -> Map.of("error", "Unknown tool: " + name);
            };
        } catch (Exception ex) {
            return Map.of("error", ex.getMessage() != null ? ex.getMessage() : "Tool execution failed");
        }
    }

    private Object runListMyWorkspaces(UUID currentUserId, Map<String, AiReferenceDto> refs) {
        PagedResponse<WorkspaceResponse> page = workspaceService.listWorkspaces(
                currentUserId, PageRequest.of(0, MAX_LIST_RESULTS, Sort.by(Sort.Direction.DESC, "createdAt")));
        List<Map<String, Object>> items = new ArrayList<>();
        for (WorkspaceResponse ws : page.content()) {
            addWorkspaceRef(refs, ws);
            items.add(mapWorkspace(ws));
        }
        return Map.of("totalWorkspaces", page.totalElements(), "workspaces", items);
    }

    private Object runListWorkspaceProjects(JsonNode args,
                                            UUID currentUserId,
                                            Map<String, AiReferenceDto> refs) {
        UUID workspaceId = requireUuid(args, "workspaceId");
        ProjectStatus status = parseEnum(args.path("status").asText(null), ProjectStatus.class);
        String search = textOrNull(args, "search");
        UUID managerId = uuidOrNull(args, "managerId");

        PagedResponse<ProjectResponse> page = projectService.listWorkspaceProjects(
                workspaceId,
                status,
                search,
                managerId,
                currentUserId,
                PageRequest.of(0, MAX_LIST_RESULTS, Sort.by(Sort.Direction.DESC, "createdAt"))
        );

        List<Map<String, Object>> items = new ArrayList<>();
        for (ProjectResponse proj : page.content()) {
            addProjectRef(refs, proj);
            items.add(mapProject(proj));
        }
        return Map.of("totalProjects", page.totalElements(), "projects", items);
    }

    private Object runListWorkspaceMembers(JsonNode args, UUID currentUserId) {
        UUID workspaceId = requireUuid(args, "workspaceId");
        PagedResponse<?> page = workspaceService.listMembers(
                workspaceId, currentUserId, PageRequest.of(0, 50));
        return Map.of("totalMembers", page.totalElements(), "members", page.content());
    }

    private Object runGetProjectBoard(JsonNode args, UUID currentUserId, Map<String, AiReferenceDto> refs) {
        UUID projectId = requireUuid(args, "projectId");
        ProjectResponse project = projectService.getProject(projectId, currentUserId);
        addProjectRef(refs, project);

        var stages = stageService.listProjectStages(projectId, currentUserId);
        PagedResponse<TaskResponse> taskPage = taskService.listProjectTasks(
                projectId,
                null,
                null,
                currentUserId,
                PageRequest.of(0, 30, Sort.by(Sort.Direction.DESC, "createdAt"))
        );

        List<Map<String, Object>> taskSummaries = new ArrayList<>();
        for (TaskResponse task : taskPage.content()) {
            addTaskRef(refs, task);
            taskSummaries.add(mapTask(task));
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("project", mapProject(project));
        result.put("stages", stages);
        result.put("totalTasks", taskPage.totalElements());
        result.put("tasks", taskSummaries);
        return result;
    }

    private Object runQueryTasks(JsonNode args, UUID currentUserId, Map<String, AiReferenceDto> refs) {
        UUID workspaceId = uuidOrNull(args, "workspaceId");
        UUID projectId = uuidOrNull(args, "projectId");
        boolean assignedToMe = args.path("assignedToMe").asBoolean(false);
        UUID assigneeId = assignedToMe ? currentUserId : uuidOrNull(args, "assigneeId");
        String status = textOrNull(args, "status");
        TaskPriority priority = parseEnum(args.path("priority").asText(null), TaskPriority.class);
        boolean overdueOnly = args.path("overdueOnly").asBoolean(false);
        Instant overdueCutoff = overdueOnly ? Instant.now() : null;
        String search = textOrNull(args, "search");

        var page = taskRepository.findAllAccessibleByUserWithFilters(
                currentUserId,
                workspaceId,
                projectId,
                assigneeId,
                status,
                priority,
                overdueCutoff,
                search,
                PageRequest.of(0, MAX_LIST_RESULTS, Sort.by(Sort.Direction.ASC, "dueDate")
                        .and(Sort.by(Sort.Direction.DESC, "createdAt")))
        );

        List<Map<String, Object>> items = new ArrayList<>();
        for (var entity : page.getContent()) {
            TaskResponse task = taskMapper.toResponse(entity);
            addTaskRef(refs, task);
            items.add(mapTask(task));
        }
        return Map.of("totalMatchingTasks", page.getTotalElements(), "tasks", items);
    }

    private Object runGetTaskDetails(JsonNode args, UUID currentUserId, Map<String, AiReferenceDto> refs) {
        UUID taskId = requireUuid(args, "taskId");
        TaskResponse task = taskService.getTask(taskId, currentUserId);
        addTaskRef(refs, task);

        PagedResponse<CommentResponse> commentsPage = commentService.listTaskComments(
                taskId, currentUserId, PageRequest.of(0, 20, Sort.by(Sort.Direction.ASC, "createdAt")));

        List<Map<String, Object>> sanitizedComments = new ArrayList<>();
        for (CommentResponse c : commentsPage.content()) {
            Map<String, Object> commentMap = new LinkedHashMap<>();
            commentMap.put("id", c.id());
            commentMap.put("authorName", c.authorName());
            commentMap.put("content", sanitizeForPrompt(c.content(), 800));
            commentMap.put("createdAt", c.createdAt());
            commentMap.put("updatedAt", c.updatedAt());
            sanitizedComments.add(commentMap);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("task", mapTaskFull(task));
        result.put("commentCount", commentsPage.totalElements());
        result.put("comments", sanitizedComments);
        return result;
    }

    private Map<String, Object> mapWorkspace(WorkspaceResponse ws) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", ws.id());
        map.put("name", ws.name());
        map.put("description", sanitizeForPrompt(ws.description(), 300));
        map.put("ownerName", ws.ownerName());
        map.put("yourRole", ws.currentUserRole());
        map.put("createdAt", ws.createdAt());
        return map;
    }

    private Map<String, Object> mapProject(ProjectResponse proj) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", proj.id());
        map.put("workspaceId", proj.workspaceId());
        map.put("name", proj.name());
        map.put("description", sanitizeForPrompt(proj.description(), 300));
        map.put("status", proj.status());
        map.put("leadName", proj.managerName());
        map.put("startDate", proj.startDate());
        map.put("endDate", proj.endDate());
        return map;
    }

    private Map<String, Object> mapTask(TaskResponse task) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", task.id());
        map.put("projectId", task.projectId());
        map.put("projectName", task.projectName());
        map.put("title", task.title());
        map.put("status", task.status());
        map.put("stageDone", task.stageDone());
        map.put("priority", task.priority());
        map.put("assigneeName", task.assigneeName());
        map.put("dueDate", task.dueDate());
        map.put("overdue", isOverdue(task));
        return map;
    }

    private Map<String, Object> mapTaskFull(TaskResponse task) {
        Map<String, Object> map = mapTask(task);
        map.put("description", sanitizeForPrompt(task.description(), 1200));
        map.put("createdByName", task.createdByName());
        map.put("createdAt", task.createdAt());
        map.put("updatedAt", task.updatedAt());
        return map;
    }

    private boolean isOverdue(TaskResponse task) {
        if (task.dueDate() == null || task.stageDone()) {
            return false;
        }
        String upperStatus = task.status() != null ? task.status().toUpperCase(Locale.ROOT) : "";
        if ("DONE".equals(upperStatus) || "CANCELLED".equals(upperStatus)) {
            return false;
        }
        return task.dueDate().isBefore(Instant.now());
    }

    private void addWorkspaceRef(Map<String, AiReferenceDto> refs, WorkspaceResponse ws) {
        if (refs.size() >= 8) return;
        String key = "WORKSPACE:" + ws.id();
        refs.putIfAbsent(key, new AiReferenceDto(
                "WORKSPACE",
                ws.id().toString(),
                ws.name(),
                ws.ownerName() != null ? "Owner: " + ws.ownerName() : "Workspace",
                "/workspaces/" + ws.id()
        ));
    }

    private void addProjectRef(Map<String, AiReferenceDto> refs, ProjectResponse proj) {
        if (refs.size() >= 8) return;
        String key = "PROJECT:" + proj.id();
        refs.putIfAbsent(key, new AiReferenceDto(
                "PROJECT",
                proj.id().toString(),
                proj.name(),
                proj.status().name() + (proj.managerName() != null ? " • Lead: " + proj.managerName() : ""),
                "/projects/" + proj.id()
        ));
    }

    private void addTaskRef(Map<String, AiReferenceDto> refs, TaskResponse task) {
        if (refs.size() >= 8) return;
        String key = "TASK:" + task.id();
        String subtitle = (task.projectName() != null ? task.projectName() + " • " : "")
                + task.status() + " • " + task.priority();
        refs.putIfAbsent(key, new AiReferenceDto(
                "TASK",
                task.id().toString(),
                task.title(),
                subtitle,
                "/projects/" + task.projectId() + "/tasks/" + task.id()
        ));
    }

    static String sanitizeForPrompt(String text, int maxLen) {
        if (!StringUtils.hasText(text)) {
            return "";
        }
        String stripped = BASE64_IMAGE_PATTERN.matcher(text).replaceAll("[attached image: $1]").trim();
        if (stripped.length() <= maxLen) {
            return stripped;
        }
        return stripped.substring(0, maxLen) + "...";
    }

    private ObjectNode createTool(String name,
                                  String description,
                                  Map<String, ObjectNode> properties,
                                  List<String> required) {
        ObjectNode tool = objectMapper.createObjectNode();
        tool.put("name", name);
        tool.put("description", description);

        ObjectNode params = tool.putObject("parameters");
        params.put("type", "OBJECT");

        ObjectNode propsNode = params.putObject("properties");
        properties.forEach(propsNode::set);

        if (!required.isEmpty()) {
            ArrayNode reqArray = params.putArray("required");
            required.forEach(reqArray::add);
        }
        return tool;
    }

    private ObjectNode prop(String type, String description) {
        ObjectNode node = objectMapper.createObjectNode();
        node.put("type", type);
        node.put("description", description);
        return node;
    }

    private UUID requireUuid(JsonNode args, String field) {
        String raw = textOrNull(args, field);
        if (raw == null) {
            throw new IllegalArgumentException("Missing required parameter: " + field);
        }
        return UUID.fromString(raw);
    }

    private UUID uuidOrNull(JsonNode args, String field) {
        String raw = textOrNull(args, field);
        if (raw == null) {
            return null;
        }
        try {
            return UUID.fromString(raw);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private String textOrNull(JsonNode args, String field) {
        if (args == null || !args.hasNonNull(field)) {
            return null;
        }
        String val = args.get(field).asText("").trim();
        return val.isEmpty() ? null : val;
    }

    private <E extends Enum<E>> E parseEnum(String raw, Class<E> enumType) {
        if (!StringUtils.hasText(raw)) {
            return null;
        }
        try {
            return Enum.valueOf(enumType, raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
