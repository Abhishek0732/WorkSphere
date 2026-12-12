package com.worksphere.comment.controller;

import com.worksphere.comment.dto.CommentRequest;
import com.worksphere.comment.dto.CommentResponse;
import com.worksphere.comment.dto.ReactionSummaryDto;
import com.worksphere.comment.dto.ToggleReactionRequest;
import com.worksphere.comment.service.CommentService;
import com.worksphere.common.dto.ApiResponse;
import com.worksphere.common.dto.PagedResponse;
import com.worksphere.security.SecurityUtils;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CommentController {

    private final CommentService commentService;

    @PostMapping("/tasks/{id}/comments")
    public ResponseEntity<ApiResponse<CommentResponse>> addComment(
            @PathVariable("id") UUID taskId,
            @Valid @RequestBody CommentRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        CommentResponse response = commentService.addComment(taskId, request, currentUserId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Comment added successfully", response));
    }

    @GetMapping("/tasks/{id}/comments")
    public ResponseEntity<ApiResponse<PagedResponse<CommentResponse>>> listComments(
            @PathVariable("id") UUID taskId,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.ASC) Pageable pageable) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PagedResponse<CommentResponse> response = commentService.listTaskComments(taskId, currentUserId, pageable);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @PutMapping("/comments/{id}")
    public ResponseEntity<ApiResponse<CommentResponse>> updateComment(
            @PathVariable("id") UUID commentId,
            @Valid @RequestBody CommentRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        CommentResponse response = commentService.updateComment(commentId, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Comment updated", response));
    }

    @DeleteMapping("/comments/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteComment(@PathVariable("id") UUID commentId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        commentService.deleteComment(commentId, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Comment deleted"));
    }

    @PostMapping("/comments/{id}/reactions")
    public ResponseEntity<ApiResponse<List<ReactionSummaryDto>>> toggleReaction(
            @PathVariable("id") UUID commentId,
            @Valid @RequestBody ToggleReactionRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(commentService.toggleReaction(commentId, request.emoji(), currentUserId)));
    }
}
