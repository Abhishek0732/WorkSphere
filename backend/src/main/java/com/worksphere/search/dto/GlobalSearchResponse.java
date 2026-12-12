package com.worksphere.search.dto;

import java.util.List;

public record GlobalSearchResponse(
        List<SearchHit> workspaces,
        List<SearchHit> projects,
        List<SearchHit> tasks
) {

    public record SearchHit(
            String type,
            String id,
            String title,
            String subtitle,
            String url
    ) {
    }
}
