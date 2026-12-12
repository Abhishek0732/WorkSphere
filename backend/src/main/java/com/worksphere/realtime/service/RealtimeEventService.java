package com.worksphere.realtime.service;

import com.worksphere.workspace.entity.WorkspaceMember;
import com.worksphere.workspace.repository.WorkspaceMemberRepository;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Manages per-user Server-Sent Events (SSE) subscriptions for live notifications and board updates.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RealtimeEventService {

    private static final long EMITTER_TIMEOUT_MS = 30 * 60_000L;

    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final Map<UUID, CopyOnWriteArrayList<SseEmitter>> emittersByUser = new ConcurrentHashMap<>();

    public SseEmitter subscribe(UUID userId) {
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT_MS);
        CopyOnWriteArrayList<SseEmitter> list =
                emittersByUser.computeIfAbsent(userId, k -> new CopyOnWriteArrayList<>());
        list.add(emitter);

        Runnable cleanup = () -> removeEmitter(userId, emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(() -> {
            cleanup.run();
            emitter.complete();
        });
        emitter.onError(err -> cleanup.run());

        try {
            emitter.send(SseEmitter.event()
                    .name("connected")
                    .data(Map.of("status", "connected"), MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException ex) {
            cleanup.run();
        }
        return emitter;
    }

    public void sendToUser(UUID userId, String eventName, Object payload) {
        if (userId == null) {
            return;
        }
        List<SseEmitter> userEmitters = emittersByUser.get(userId);
        if (userEmitters == null || userEmitters.isEmpty()) {
            return;
        }
        for (SseEmitter emitter : userEmitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name(eventName)
                        .data(payload, MediaType.APPLICATION_JSON));
            } catch (IOException | IllegalStateException ex) {
                removeEmitter(userId, emitter);
            }
        }
    }

    public void sendToWorkspaceMembers(UUID workspaceId, String eventName, Object payload) {
        if (workspaceId == null || emittersByUser.isEmpty()) {
            return;
        }
        try {
            List<WorkspaceMember> members = workspaceMemberRepository.findAllByWorkspaceIdWithUser(workspaceId);
            for (WorkspaceMember member : members) {
                sendToUser(member.getUser().getId(), eventName, payload);
            }
        } catch (Exception ex) {
            log.debug("Failed broadcasting workspace event {}: {}", eventName, ex.getMessage());
        }
    }

    private void removeEmitter(UUID userId, SseEmitter emitter) {
        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(userId);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                emittersByUser.remove(userId, list);
            }
        }
    }
}
