package com.worksphere.project.mapper;

import com.worksphere.project.dto.ProjectMemberResponse;
import com.worksphere.project.dto.ProjectResponse;
import com.worksphere.project.entity.Project;
import com.worksphere.project.entity.ProjectMember;
import com.worksphere.user.entity.User;
import org.springframework.stereotype.Component;

@Component
public class ProjectMapper {

    public ProjectResponse toResponse(Project project) {
        return toResponse(project, null);
    }

    public ProjectResponse toResponse(Project project, User manager) {
        return new ProjectResponse(
                project.getId(),
                project.getWorkspace().getId(),
                project.getName(),
                project.getDescription(),
                project.getStatus(),
                project.getStartDate(),
                project.getEndDate(),
                manager != null ? manager.getId() : null,
                manager != null ? manager.getName() : null,
                manager != null ? manager.getAvatarUrl() : null,
                project.getCreatedAt(),
                project.getUpdatedAt()
        );
    }

    public ProjectMemberResponse toMemberResponse(ProjectMember member) {
        return new ProjectMemberResponse(
                member.getId(),
                member.getProject().getId(),
                member.getUser().getId(),
                member.getUser().getName(),
                member.getUser().getEmail(),
                member.getUser().getAvatarUrl(),
                member.getRole(),
                member.getJoinedAt()
        );
    }
}
