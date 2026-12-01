package com.worksphere.stage.mapper;

import com.worksphere.stage.dto.StageResponse;
import com.worksphere.stage.entity.ProjectStage;
import org.springframework.stereotype.Component;

@Component
public class StageMapper {

    public StageResponse toResponse(ProjectStage stage) {
        return new StageResponse(
                stage.getId(),
                stage.getProject().getId(),
                stage.getName(),
                stage.getPosition() != null ? stage.getPosition() : 0,
                stage.isDone(),
                stage.getCreatedAt(),
                stage.getUpdatedAt()
        );
    }
}
