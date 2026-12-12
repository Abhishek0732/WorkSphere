-- V9: Stage task ordering, soft delete with undo/trash, task dependencies, and saved board views

ALTER TABLE tasks ADD COLUMN position INT NOT NULL DEFAULT 0;
ALTER TABLE tasks ADD COLUMN deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tasks ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL;
CREATE INDEX idx_task_stage_pos ON tasks (stage_id, position);
CREATE INDEX idx_task_deleted ON tasks (project_id, deleted);

CREATE TABLE task_dependencies (
    id CHAR(36) PRIMARY KEY,
    task_id CHAR(36) NOT NULL,
    depends_on_task_id CHAR(36) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_td_task
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    CONSTRAINT fk_td_depends_on
        FOREIGN KEY (depends_on_task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    CONSTRAINT uk_task_dep
        UNIQUE (task_id, depends_on_task_id),
    INDEX idx_td_task (task_id),
    INDEX idx_td_depends_on (depends_on_task_id)
) ENGINE=InnoDB;

CREATE TABLE saved_board_views (
    id CHAR(36) PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    project_id CHAR(36) NOT NULL,
    name VARCHAR(80) NOT NULL,
    filters_json TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sbv_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_sbv_project
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT uk_sbv_user_proj_name
        UNIQUE (user_id, project_id, name),
    INDEX idx_sbv_user_proj (user_id, project_id)
) ENGINE=InnoDB;
