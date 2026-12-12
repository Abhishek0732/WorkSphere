package com.worksphere.task.controller;

import com.worksphere.activity.dto.ActivityLogResponse;
import com.worksphere.common.dto.ApiResponse;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.security.SecurityUtils;
import com.worksphere.task.dto.AssignTaskRequest;
import com.worksphere.task.dto.CreateTaskRequest;
import com.worksphere.task.dto.ReorderTasksRequest;
import com.worksphere.task.dto.TaskResponse;
import com.worksphere.task.dto.UpdateTaskRequest;
import com.worksphere.task.dto.UpdateTaskStatusRequest;
import com.worksphere.task.enums.TaskPriority;
import com.worksphere.task.service.TaskService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.data.web.SortDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class TaskController {

    private final TaskService taskService;

    @PostMapping("/projects/{id}/tasks")
    public ResponseEntity<ApiResponse<TaskResponse>> createTask(
            @PathVariable("id") UUID projectId,
            @Valid @RequestBody CreateTaskRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        TaskResponse response = taskService.createTask(projectId, request, currentUserId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Task created successfully", response));
    }

    @GetMapping("/projects/{id}/tasks")
    public ResponseEntity<ApiResponse<PagedResponse<TaskResponse>>> listProjectTasks(
            @PathVariable("id") UUID projectId,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "priority", required = false) TaskPriority priority,
            @PageableDefault(size = 100)
            @SortDefault.SortDefaults({
                    @SortDefault(sort = "position", direction = Sort.Direction.ASC),
                    @SortDefault(sort = "createdAt", direction = Sort.Direction.ASC)
            }) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<TaskResponse> response = taskService.listProjectTasks(projectId, status, priority, currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @PutMapping("/projects/{id}/tasks/reorder")
    public ResponseEntity<ApiResponse<Void>> reorderTasks(
            @PathVariable("id") UUID projectId,
            @Valid @RequestBody ReorderTasksRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        taskService.reorderTasks(projectId, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Tasks reordered"));
    }

    @GetMapping("/projects/{id}/tasks/trash")
    public ResponseEntity<ApiResponse<List<TaskResponse>>> listDeletedTasks(@PathVariable("id") UUID projectId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(taskService.listDeletedTasks(projectId, currentUserId)));
    }

    @GetMapping("/tasks/{id}")
    public ResponseEntity<ApiResponse<TaskResponse>> getTask(@PathVariable("id") UUID id) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        TaskResponse response = taskService.getTask(id, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @PutMapping("/tasks/{id}")
    public ResponseEntity<ApiResponse<TaskResponse>> updateTask(
            @PathVariable("id") UUID id,
            @Valid @RequestBody UpdateTaskRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        TaskResponse response = taskService.updateTask(id, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Task updated successfully", response));
    }

    @PatchMapping("/tasks/{id}/status")
    public ResponseEntity<ApiResponse<TaskResponse>> updateStatus(
            @PathVariable("id") UUID id,
            @Valid @RequestBody UpdateTaskStatusRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        TaskResponse response = taskService.updateStatus(id, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Task status updated", response));
    }

    @PatchMapping("/tasks/{id}/assignee")
    public ResponseEntity<ApiResponse<TaskResponse>> assignTask(
            @PathVariable("id") UUID id,
            @RequestBody AssignTaskRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        TaskResponse response = taskService.assignTask(id, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Task assignee updated", response));
    }

    @DeleteMapping("/tasks/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteTask(@PathVariable("id") UUID id) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        taskService.deleteTask(id, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Task moved to trash"));
    }

    @PostMapping("/tasks/{id}/restore")
    public ResponseEntity<ApiResponse<TaskResponse>> restoreTask(@PathVariable("id") UUID id) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok("Task restored", taskService.restoreTask(id, currentUserId)));
    }

    @DeleteMapping("/tasks/{id}/permanent")
    public ResponseEntity<ApiResponse<Void>> permanentlyDeleteTask(@PathVariable("id") UUID id) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        taskService.permanentlyDeleteTask(id, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Task permanently deleted"));
    }

    @GetMapping("/tasks/{id}/activities")
    public ResponseEntity<ApiResponse<PagedResponse<ActivityLogResponse>>> listTaskActivities(
            @PathVariable("id") UUID id,
            @PageableDefault(size = 30, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(taskService.listTaskActivities(id, currentUserId, pageable)));
    }

    @GetMapping("/users/me/tasks")
    public ResponseEntity<ApiResponse<PagedResponse<TaskResponse>>> listMyTasks(
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "priority", required = false) TaskPriority priority,
            @RequestParam(name = "q", required = false) String search,
            @PageableDefault(size = 15, sort = "dueDate", direction = Sort.Direction.ASC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<TaskResponse> response = taskService.listMyTasks(status, priority, search, currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }
}
