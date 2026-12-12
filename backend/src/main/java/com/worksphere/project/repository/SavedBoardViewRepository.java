package com.worksphere.project.repository;

import com.worksphere.project.entity.SavedBoardView;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SavedBoardViewRepository extends JpaRepository<SavedBoardView, UUID> {

    List<SavedBoardView> findAllByUserIdAndProjectIdOrderByCreatedAtAsc(UUID userId, UUID projectId);

    boolean existsByUserIdAndProjectIdAndNameIgnoreCase(UUID userId, UUID projectId, String name);
}
