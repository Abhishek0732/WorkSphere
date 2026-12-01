package com.worksphere.comment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CommentRequest(
        @NotBlank(message = "Comment content is required")
        @Size(min = 1, max = 5000000, message = "Comment must not exceed 5MB")
        String content
) {
}
