package com.worksphere.ai.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.Map;

public record AiExecuteActionRequest(
        @NotBlank(message = "Action type is required")
        String actionType,

        Map<String, Object> payload
) {
}
