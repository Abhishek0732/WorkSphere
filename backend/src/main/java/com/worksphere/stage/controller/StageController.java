package com.worksphere.stage.controller;

import com.worksphere.common.dto.ApiResponse;
import com.worksphere.security.SecurityUtils;
import com.worksphere.stage.dto.CreateStageRequest;
import com.worksphere.stage.dto.ReorderStagesRequest;
import com.worksphere.stage.dto.StageResponse;
import com.worksphere.stage.dto.UpdateStageRequest;
import com.worksphere.stage.service.StageService;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class StageController {

    private final StageService stageService;

    @GetMapping("/projects/{id}/stages")
    public ResponseEntity<ApiResponse<List<StageResponse>>> listStages(@PathVariable("id") UUID projectId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        List<StageResponse> stages = stageService.listProjectStages(projectId, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok(stages));
    }

    @PostMapping("/projects/{id}/stages")
    public ResponseEntity<ApiResponse<StageResponse>> createStage(
            @PathVariable("id") UUID projectId,
            @Valid @RequestBody CreateStageRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        StageResponse stage = stageService.createStage(projectId, request, currentUserId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Stage created successfully", stage));
    }

    @PutMapping("/projects/{id}/stages/reorder")
    public ResponseEntity<ApiResponse<List<StageResponse>>> reorderStages(
            @PathVariable("id") UUID projectId,
            @Valid @RequestBody ReorderStagesRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        List<StageResponse> reordered = stageService.reorderStages(projectId, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Stages reordered", reordered));
    }

    @PutMapping("/stages/{id}")
    public ResponseEntity<ApiResponse<StageResponse>> updateStage(
            @PathVariable("id") UUID stageId,
            @Valid @RequestBody UpdateStageRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        StageResponse updated = stageService.updateStage(stageId, request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Stage updated successfully", updated));
    }

    @DeleteMapping("/stages/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteStage(@PathVariable("id") UUID stageId) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        stageService.deleteStage(stageId, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok("Stage deleted successfully"));
    }
}
