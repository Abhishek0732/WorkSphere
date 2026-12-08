package com.worksphere.ai.controller;

import com.worksphere.ai.dto.AiQueryRequest;
import com.worksphere.ai.dto.AiQueryResponse;
import com.worksphere.ai.dto.AiStatusResponse;
import com.worksphere.ai.service.AiChatService;
import com.worksphere.ai.service.AiChatService.AiStreamCallbacks;
import com.worksphere.ai.service.AiChatService.PreparedQueryContext;
import com.worksphere.common.dto.ApiResponse;
import com.worksphere.security.SecurityUtils;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * REST and SSE endpoints for querying WorkSphere data through the Gemini AI assistant.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/ai")
@RequiredArgsConstructor
public class AiController {

    private static final long STREAM_TIMEOUT_MS = 120_000L;

    private final AiChatService aiChatService;

    @GetMapping("/status")
    public ResponseEntity<ApiResponse<AiStatusResponse>> getStatus() {
        return ResponseEntity.ok(ApiResponse.ok(aiChatService.getStatus()));
    }

    @PostMapping("/query")
    public ResponseEntity<ApiResponse<AiQueryResponse>> query(@Valid @RequestBody AiQueryRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        AiQueryResponse response = aiChatService.query(request, currentUserId);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @PostMapping(value = "/query/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> streamQuery(@Valid @RequestBody AiQueryRequest request) {
        UUID currentUserId = SecurityUtils.getCurrentUserId();
        PreparedQueryContext context = aiChatService.prepareQuery(request, currentUserId);

        SseEmitter emitter = new SseEmitter(STREAM_TIMEOUT_MS);
        AtomicBoolean closed = new AtomicBoolean(false);
        emitter.onCompletion(() -> closed.set(true));
        emitter.onTimeout(() -> {
            closed.set(true);
            emitter.complete();
        });
        emitter.onError((err) -> closed.set(true));

        CompletableFuture.runAsync(() -> {
            try {
                aiChatService.executeStream(context, new AiStreamCallbacks() {
                    @Override
                    public void onStatus(String message) {
                        sendEvent(emitter, closed, "status", Map.of("message", message));
                    }

                    @Override
                    public void onToken(String textChunk) {
                        sendEvent(emitter, closed, "token", Map.of("text", textChunk));
                    }

                    @Override
                    public void onDone(AiQueryResponse response) {
                        sendEvent(emitter, closed, "done", Map.of(
                                "references", response.references(),
                                "toolsUsed", response.toolsUsed()
                        ));
                    }
                });
                if (!closed.get()) {
                    emitter.complete();
                }
            } catch (Exception ex) {
                log.warn("AI streaming failed: {}", ex.getMessage());
                String message = ex.getMessage() != null ? ex.getMessage() : "Unable to generate AI response.";
                sendEvent(emitter, closed, "error", Map.of("message", message));
                if (!closed.get()) {
                    emitter.complete();
                }
            }
        });

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .header("X-Accel-Buffering", "no")
                .body(emitter);
    }

    private void sendEvent(SseEmitter emitter, AtomicBoolean closed, String eventName, Object data) {
        if (closed.get()) {
            return;
        }
        try {
            emitter.send(SseEmitter.event()
                    .name(eventName)
                    .data(data, MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException ex) {
            closed.set(true);
        }
    }
}
