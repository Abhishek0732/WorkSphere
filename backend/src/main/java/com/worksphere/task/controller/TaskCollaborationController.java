package com.worksphere.task.controller;

import com.worksphere.common.dto.ApiResponse;
import com.worksphere.common.service.RateLimitService;
import com.worksphere.security.SecurityUtils;
import com.worksphere.task.dto.AddDependencyRequest;
import com.worksphere.task.dto.AttachmentDto;
import com.worksphere.task.dto.CreateLabelRequest;
import com.worksphere.task.dto.CreateSubtaskRequest;
import com.worksphere.task.dto.LabelDto;
import com.worksphere.task.dto.SubtaskDto;
import com.worksphere.task.dto.TaskDependenciesResponse;
import com.worksphere.task.dto.TaskResponse;
import com.worksphere.task.dto.UpdateSubtaskRequest;
import com.worksphere.task.dto.UpdateTaskLabelsRequest;
import com.worksphere.task.dto.UploadAttachmentRequest;
import com.worksphere.task.entity.TaskAttachment;
import com.worksphere.task.service.TaskCollaborationService;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class TaskCollaborationController {

    private static final Set<String> SAFE_DOWNLOAD_MIME_TYPES = Set.of(
            "image/png",
            "image/jpeg",
            "image/jpg",
            "image/webp",
            "image/gif",
            "application/pdf",
            "text/plain",
            "text/csv",
            "application/json",
            "application/zip",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    private final TaskCollaborationService collaborationService;

    @Autowired(required = false)
    private RateLimitService rateLimitService;

    // ---- Subtasks ----

    @GetMapping("/tasks/{id}/subtasks")
    public ResponseEntity<ApiResponse<List<SubtaskDto>>> listSubtasks(@PathVariable("id") UUID taskId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(collaborationService.listSubtasks(taskId, userId)));
    }

    @PostMapping("/tasks/{id}/subtasks")
    public ResponseEntity<ApiResponse<SubtaskDto>> createSubtask(
            @PathVariable("id") UUID taskId,
            @Valid @RequestBody CreateSubtaskRequest request) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Subtask added", collaborationService.createSubtask(taskId, request, userId)));
    }

    @PatchMapping("/subtasks/{id}")
    public ResponseEntity<ApiResponse<SubtaskDto>> updateSubtask(
            @PathVariable("id") UUID subtaskId,
            @Valid @RequestBody UpdateSubtaskRequest request) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok("Subtask updated", collaborationService.updateSubtask(subtaskId, request, userId)));
    }

    @DeleteMapping("/subtasks/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteSubtask(@PathVariable("id") UUID subtaskId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        collaborationService.deleteSubtask(subtaskId, userId);
        return ResponseEntity.ok(ApiResponse.ok("Subtask removed"));
    }

    // ---- Labels ----

    @GetMapping("/projects/{id}/labels")
    public ResponseEntity<ApiResponse<List<LabelDto>>> listProjectLabels(@PathVariable("id") UUID projectId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(collaborationService.listProjectLabels(projectId, userId)));
    }

    @PostMapping("/projects/{id}/labels")
    public ResponseEntity<ApiResponse<LabelDto>> createProjectLabel(
            @PathVariable("id") UUID projectId,
            @Valid @RequestBody CreateLabelRequest request) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Label created", collaborationService.createProjectLabel(projectId, request, userId)));
    }

    @DeleteMapping("/labels/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteProjectLabel(@PathVariable("id") UUID labelId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        collaborationService.deleteProjectLabel(labelId, userId);
        return ResponseEntity.ok(ApiResponse.ok("Label deleted"));
    }

    @PutMapping("/tasks/{id}/labels")
    public ResponseEntity<ApiResponse<List<LabelDto>>> updateTaskLabels(
            @PathVariable("id") UUID taskId,
            @Valid @RequestBody UpdateTaskLabelsRequest request) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok("Labels updated", collaborationService.updateTaskLabels(taskId, request, userId)));
    }

    // ---- File Attachments ----

    @GetMapping("/tasks/{id}/attachments")
    public ResponseEntity<ApiResponse<List<AttachmentDto>>> listAttachments(@PathVariable("id") UUID taskId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(collaborationService.listAttachments(taskId, userId)));
    }

    @PostMapping("/tasks/{id}/attachments")
    public ResponseEntity<ApiResponse<AttachmentDto>> uploadAttachment(
            @PathVariable("id") UUID taskId,
            @Valid @RequestBody UploadAttachmentRequest request) {
        UUID userId = SecurityUtils.getCurrentUserId();
        if (rateLimitService != null) {
            rateLimitService.enforce(
                    "upload:attachment:" + userId,
                    20,
                    Duration.ofMinutes(1),
                    "Too many attachment uploads. Please wait a minute."
            );
        }
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Attachment uploaded", collaborationService.uploadAttachment(taskId, request, userId)));
    }

    @GetMapping("/attachments/{id}/download")
    public ResponseEntity<byte[]> downloadAttachment(@PathVariable("id") UUID attachmentId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        TaskAttachment attachment = collaborationService.downloadAttachment(attachmentId, userId);
        byte[] bytes = Base64.getDecoder().decode(attachment.getDataBase64());
        MediaType mediaType = resolveSafeDownloadMediaType(attachment.getContentType());
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + attachment.getFileName().replace("\"", "_") + "\"")
                .body(bytes);
    }

    private MediaType resolveSafeDownloadMediaType(String rawContentType) {
        if (rawContentType == null) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        try {
            MediaType parsed = MediaType.parseMediaType(rawContentType.trim());
            String normalized = (parsed.getType() + "/" + parsed.getSubtype()).toLowerCase();
            return SAFE_DOWNLOAD_MIME_TYPES.contains(normalized)
                    ? MediaType.parseMediaType(normalized)
                    : MediaType.APPLICATION_OCTET_STREAM;
        } catch (Exception ex) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    @DeleteMapping("/attachments/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteAttachment(@PathVariable("id") UUID attachmentId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        collaborationService.deleteAttachment(attachmentId, userId);
        return ResponseEntity.ok(ApiResponse.ok("Attachment deleted"));
    }

    // ---- Watchers & Clone ----

    @PostMapping("/tasks/{id}/watch")
    public ResponseEntity<ApiResponse<Map<String, Object>>> watchTask(@PathVariable("id") UUID taskId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(collaborationService.watchTask(taskId, userId)));
    }

    @DeleteMapping("/tasks/{id}/watch")
    public ResponseEntity<ApiResponse<Map<String, Object>>> unwatchTask(@PathVariable("id") UUID taskId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(collaborationService.unwatchTask(taskId, userId)));
    }

    @PostMapping("/tasks/{id}/clone")
    public ResponseEntity<ApiResponse<TaskResponse>> cloneTask(@PathVariable("id") UUID taskId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Task duplicated", collaborationService.cloneTask(taskId, userId)));
    }

    // ---- Dependencies ----

    @GetMapping("/tasks/{id}/dependencies")
    public ResponseEntity<ApiResponse<TaskDependenciesResponse>> listDependencies(@PathVariable("id") UUID taskId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(collaborationService.listDependencies(taskId, userId)));
    }

    @PostMapping("/tasks/{id}/dependencies")
    public ResponseEntity<ApiResponse<TaskDependenciesResponse>> addDependency(
            @PathVariable("id") UUID taskId,
            @Valid @RequestBody AddDependencyRequest request) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Dependency added",
                        collaborationService.addDependency(taskId, request.dependsOnTaskId(), userId)));
    }

    @DeleteMapping("/tasks/{id}/dependencies/{dependsOnTaskId}")
    public ResponseEntity<ApiResponse<TaskDependenciesResponse>> removeDependency(
            @PathVariable("id") UUID taskId,
            @PathVariable("dependsOnTaskId") UUID dependsOnTaskId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok("Dependency removed",
                collaborationService.removeDependency(taskId, dependsOnTaskId, userId)));
    }
}
