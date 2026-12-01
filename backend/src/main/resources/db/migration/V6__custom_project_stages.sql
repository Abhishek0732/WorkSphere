CREATE TABLE project_stages (
    id CHAR(36) PRIMARY KEY,
    project_id CHAR(36) NOT NULL,
    name VARCHAR(100) NOT NULL,
    position INT NOT NULL DEFAULT 0,
    is_done BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT fk_stage_project
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT uk_project_stage_name
        UNIQUE (project_id, name),
    INDEX idx_stage_project_pos (project_id, position)
) ENGINE=InnoDB;

ALTER TABLE tasks MODIFY status VARCHAR(100) NOT NULL;
ALTER TABLE tasks ADD COLUMN stage_id CHAR(36) NULL;
ALTER TABLE tasks ADD CONSTRAINT fk_task_stage FOREIGN KEY (stage_id) REFERENCES project_stages(id) ON DELETE SET NULL;
CREATE INDEX idx_task_stage ON tasks (stage_id);
