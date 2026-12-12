package com.worksphere.realtime.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Manages per-user Server-Sent Events (SSE) subscriptions with Redis Pub/Sub fan-out across backend replicas.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RealtimeEventService {

    public static final String PUBSUB_CHANNEL = "worksphere:events";
    private static final long EMITTER_TIMEOUT_MS = 30 * 60_000L;
    private static final int MAX_EMITTERS_PER_USER = 10;

    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final Map<UUID, CopyOnWriteArrayList<SseEmitter>> emittersByUser = new ConcurrentHashMap<>();

    @Autowired(required = false)
    private StringRedisTemplate redisTemplate;

    @Autowired(required = false)
    private ObjectMapper objectMapper;

    @Value("${app.redis.enabled:true}")
    private boolean redisEnabled = true;

    public SseEmitter subscribe(UUID userId) {
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT_MS);
        CopyOnWriteArrayList<SseEmitter> list =
                emittersByUser.computeIfAbsent(userId, k -> new CopyOnWriteArrayList<>());
        synchronized (list) {
            while (list.size() >= MAX_EMITTERS_PER_USER) {
                SseEmitter oldest = list.remove(0);
                try {
                    oldest.complete();
                } catch (Exception ignored) {
                    // ignore already completed emitter
                }
            }
            list.add(emitter);
        }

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
        if (tryPublishOverRedis(List.of(userId), eventName, payload)) {
            return;
        }
        deliverLocally(userId, eventName, payload);
    }

    public void sendToWorkspaceMembers(UUID workspaceId, String eventName, Object payload) {
        if (workspaceId == null) {
            return;
        }
        try {
            List<WorkspaceMember> members = workspaceMemberRepository.findAllByWorkspaceIdWithUser(workspaceId);
            List<UUID> recipientIds = members.stream()
                    .map(m -> m.getUser().getId())
                    .toList();
            if (recipientIds.isEmpty()) {
                return;
            }
            if (tryPublishOverRedis(recipientIds, eventName, payload)) {
                return;
            }
            for (UUID uid : recipientIds) {
                deliverLocally(uid, eventName, payload);
            }
        } catch (Exception ex) {
            log.debug("Failed broadcasting workspace event {}: {}", eventName, ex.getMessage());
        }
    }

    public void handlePubSubMessage(String jsonEnvelope) {
        if (objectMapper == null || jsonEnvelope == null || jsonEnvelope.isBlank()) {
            return;
        }
        try {
            JsonNode root = objectMapper.readTree(jsonEnvelope);
            String eventName = root.path("eventName").asText("");
            JsonNode payloadNode = root.get("payload");
            JsonNode targets = root.get("targetUserIds");
            if (eventName.isEmpty() || targets == null || !targets.isArray()) {
                return;
            }
            Object payload = payloadNode != null
                    ? objectMapper.treeToValue(payloadNode, Object.class)
                    : Map.of();
            for (JsonNode targetNode : targets) {
                UUID userId = UUID.fromString(targetNode.asText());
                deliverLocally(userId, eventName, payload);
            }
        } catch (Exception ex) {
            log.debug("Failed handling Redis SSE pub/sub message: {}", ex.getMessage());
        }
    }

    private boolean tryPublishOverRedis(List<UUID> targetUserIds, String eventName, Object payload) {
        if (!redisEnabled || redisTemplate == null || objectMapper == null) {
            return false;
        }
        try {
            String json = objectMapper.writeValueAsString(Map.of(
                    "targetUserIds", targetUserIds.stream().map(UUID::toString).toList(),
                    "eventName", eventName,
                    "payload", payload != null ? payload : Map.of()
            ));
            redisTemplate.convertAndSend(PUBSUB_CHANNEL, json);
            return true;
        } catch (Exception ex) {
            log.debug("Redis SSE pub/sub publish failed ({}); delivering locally", ex.getMessage());
            return false;
        }
    }

    private void deliverLocally(UUID userId, String eventName, Object payload) {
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
