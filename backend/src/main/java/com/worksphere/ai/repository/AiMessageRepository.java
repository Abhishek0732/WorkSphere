package com.worksphere.ai.repository;

import com.worksphere.ai.entity.AiMessage;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiMessageRepository extends JpaRepository<AiMessage, UUID> {

    List<AiMessage> findAllByConversationIdOrderByCreatedAtAsc(UUID conversationId);
}
