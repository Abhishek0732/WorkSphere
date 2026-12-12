package com.worksphere.comment.dto;

public record ReactionSummaryDto(
        String emoji,
        long count,
        boolean reactedByMe
) {
}
