package com.worksphere.ai.repository;

import com.worksphere.ai.entity.AiConversation;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiConversationRepository extends JpaRepository<AiConversation, UUID> {

    List<AiConversation> findAllByUserIdOrderByUpdatedAtDescCreatedAtDesc(UUID userId, Pageable pageable);

    Optional<AiConversation> findByIdAndUserId(UUID id, UUID userId);
}
