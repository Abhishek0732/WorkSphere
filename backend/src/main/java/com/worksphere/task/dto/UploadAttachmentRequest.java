package com.worksphere.task.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record UploadAttachmentRequest(
        @NotBlank(message = "File name is required")
        @Size(max = 255, message = "File name must be at most 255 characters")
        String fileName,

        @NotBlank(message = "Content type is required")
        @Size(max = 150, message = "Content type must be at most 150 characters")
        String contentType,

        @Positive(message = "File size must be positive")
        long fileSize,

        @NotBlank(message = "File data is required")
        String dataBase64
) {
}
