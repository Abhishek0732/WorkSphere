package com.worksphere.project.controller;

import com.worksphere.common.dto.ApiResponse;
import com.worksphere.project.dto.CreateSavedViewRequest;
import com.worksphere.project.dto.SavedBoardViewDto;
import com.worksphere.project.service.SavedBoardViewService;
import com.worksphere.security.SecurityUtils;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class SavedBoardViewController {

    private final SavedBoardViewService savedBoardViewService;

    @GetMapping("/projects/{id}/views")
    public ResponseEntity<ApiResponse<List<SavedBoardViewDto>>> listSavedViews(@PathVariable("id") UUID projectId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.ok(ApiResponse.ok(savedBoardViewService.listViews(projectId, userId)));
    }

    @PostMapping("/projects/{id}/views")
    public ResponseEntity<ApiResponse<SavedBoardViewDto>> createSavedView(
            @PathVariable("id") UUID projectId,
            @Valid @RequestBody CreateSavedViewRequest request) {
        UUID userId = SecurityUtils.getCurrentUserId();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Saved view created", savedBoardViewService.createView(projectId, request, userId)));
    }

    @DeleteMapping("/views/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteSavedView(@PathVariable("id") UUID viewId) {
        UUID userId = SecurityUtils.getCurrentUserId();
        savedBoardViewService.deleteView(viewId, userId);
        return ResponseEntity.ok(ApiResponse.ok("Saved view deleted"));
    }
}
