package com.worksphere.search.service;

import com.worksphere.project.entity.Project;
import com.worksphere.project.enums.ProjectStatus;
import com.worksphere.project.repository.ProjectRepository;
import com.worksphere.search.dto.GlobalSearchResponse;
import com.worksphere.search.dto.GlobalSearchResponse.SearchHit;
import com.worksphere.task.entity.Task;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.workspace.entity.Workspace;
import com.worksphere.workspace.repository.WorkspaceRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Provides tenant-scoped global search across workspaces, projects, and tasks.
 */
@Service
@RequiredArgsConstructor
public class SearchService {

    private final WorkspaceRepository workspaceRepository;
    private final ProjectRepository projectRepository;
    private final TaskRepository taskRepository;

    @Transactional(readOnly = true)
    public GlobalSearchResponse search(String query, UUID currentUserId) {
        String trimmed = query != null ? query.trim() : "";
        if (trimmed.isEmpty()) {
            return new GlobalSearchResponse(List.of(), List.of(), List.of());
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);

        List<Workspace> accessibleWorkspaces = workspaceRepository
                .findAllActiveForUser(currentUserId, PageRequest.of(0, 50, Sort.by(Sort.Direction.DESC, "createdAt")))
                .getContent();

        List<SearchHit> workspaceHits = new ArrayList<>();
        List<SearchHit> projectHits = new ArrayList<>();

        for (Workspace ws : accessibleWorkspaces) {
            if (matches(ws.getName(), lower) || matches(ws.getDescription(), lower)) {
                if (workspaceHits.size() < 5) {
                    workspaceHits.add(new SearchHit(
                            "WORKSPACE",
                            ws.getId().toString(),
                            ws.getName(),
                            "Workspace • Owner: " + ws.getOwner().getName(),
                            "/workspaces/" + ws.getId()
                    ));
                }
            }
            if (projectHits.size() < 8) {
                List<Project> matchingProjects = projectRepository.findAllActiveByWorkspaceId(
                        ws.getId(), (ProjectStatus) null, trimmed, null, PageRequest.of(0, 8)).getContent();
                for (Project p : matchingProjects) {
                    if (projectHits.size() >= 8) break;
                    projectHits.add(new SearchHit(
                            "PROJECT",
                            p.getId().toString(),
                            p.getName(),
                            ws.getName() + " • " + p.getStatus().name(),
                            "/projects/" + p.getId()
                    ));
                }
            }
        }

        List<Task> matchingTasks = taskRepository.findAllAccessibleByUserWithFilters(
                currentUserId, null, null, null, null, null, null, trimmed,
                PageRequest.of(0, 10, Sort.by(Sort.Direction.DESC, "createdAt"))
        ).getContent();

        List<SearchHit> taskHits = new ArrayList<>(matchingTasks.size());
        for (Task t : matchingTasks) {
            String prefix = t.getTaskKey() != null ? "[" + t.getTaskKey() + "] " : "";
            taskHits.add(new SearchHit(
                    "TASK",
                    t.getId().toString(),
                    prefix + t.getTitle(),
                    t.getProject().getName() + " • " + t.getStatus() + " • " + t.getPriority().name(),
                    "/projects/" + t.getProject().getId() + "/tasks/" + t.getId()
            ));
        }

        return new GlobalSearchResponse(workspaceHits, projectHits, taskHits);
    }

    private boolean matches(String value, String lowerQuery) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(lowerQuery);
    }
}
