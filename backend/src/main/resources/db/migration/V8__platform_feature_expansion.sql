-- V8: Subtasks, Labels, Task Keys, File Attachments, Watchers, Reactions/Replies, Password Reset, Preferences, AI History

ALTER TABLE projects ADD COLUMN project_key VARCHAR(12) NULL;
ALTER TABLE projects ADD COLUMN task_seq INT NOT NULL DEFAULT 0;

ALTER TABLE tasks ADD COLUMN task_key VARCHAR(24) NULL;
ALTER TABLE tasks ADD COLUMN due_reminder_sent BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX idx_task_key ON tasks (task_key);

ALTER TABLE comments ADD COLUMN parent_comment_id CHAR(36) NULL;
ALTER TABLE comments ADD CONSTRAINT fk_comment_parent FOREIGN KEY (parent_comment_id) REFERENCES comments(id) ON DELETE SET NULL;

CREATE TABLE task_subtasks (
    id CHAR(36) PRIMARY KEY,
    task_id CHAR(36) NOT NULL,
    title VARCHAR(250) NOT NULL,
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    position INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT fk_subtask_task
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    INDEX idx_subtask_task_pos (task_id, position)
) ENGINE=InnoDB;

CREATE TABLE project_labels (
    id CHAR(36) PRIMARY KEY,
    project_id CHAR(36) NOT NULL,
    name VARCHAR(50) NOT NULL,
    color VARCHAR(30) NOT NULL DEFAULT 'indigo',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_label_project
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT uk_project_label_name
        UNIQUE (project_id, name),
    INDEX idx_label_project (project_id)
) ENGINE=InnoDB;

CREATE TABLE task_labels (
    task_id CHAR(36) NOT NULL,
    label_id CHAR(36) NOT NULL,
    PRIMARY KEY (task_id, label_id),
    CONSTRAINT fk_tl_task
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    CONSTRAINT fk_tl_label
        FOREIGN KEY (label_id) REFERENCES project_labels(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE task_attachments (
    id CHAR(36) PRIMARY KEY,
    task_id CHAR(36) NOT NULL,
    uploaded_by CHAR(36) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(150) NOT NULL,
    file_size BIGINT NOT NULL,
    data_base64 MEDIUMTEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_attach_task
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    CONSTRAINT fk_attach_uploader
        FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_attach_task (task_id)
) ENGINE=InnoDB;

CREATE TABLE task_watchers (
    task_id CHAR(36) NOT NULL,
    user_id CHAR(36) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (task_id, user_id),
    CONSTRAINT fk_watcher_task
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    CONSTRAINT fk_watcher_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE comment_reactions (
    id CHAR(36) PRIMARY KEY,
    comment_id CHAR(36) NOT NULL,
    user_id CHAR(36) NOT NULL,
    emoji VARCHAR(16) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_reaction_comment
        FOREIGN KEY (comment_id) REFERENCES comments(id) ON DELETE CASCADE,
    CONSTRAINT fk_reaction_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT uk_comment_user_emoji
        UNIQUE (comment_id, user_id, emoji),
    INDEX idx_reaction_comment (comment_id)
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
    id CHAR(36) PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_prt_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_prt_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE user_preferences (
    user_id CHAR(36) PRIMARY KEY,
    mute_task_assigned BOOLEAN NOT NULL DEFAULT FALSE,
    mute_task_updated BOOLEAN NOT NULL DEFAULT FALSE,
    mute_task_status BOOLEAN NOT NULL DEFAULT FALSE,
    mute_comment_mention BOOLEAN NOT NULL DEFAULT FALSE,
    mute_task_comment BOOLEAN NOT NULL DEFAULT FALSE,
    mute_due_reminder BOOLEAN NOT NULL DEFAULT FALSE,
    email_digest_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    theme VARCHAR(20) NOT NULL DEFAULT 'light',
    updated_at TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT fk_pref_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE ai_conversations (
    id CHAR(36) PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    workspace_id CHAR(36) NULL,
    project_id CHAR(36) NULL,
    task_id CHAR(36) NULL,
    title VARCHAR(180) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT fk_aiconv_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_aiconv_user_updated (user_id, updated_at)
) ENGINE=InnoDB;

CREATE TABLE ai_messages (
    id CHAR(36) PRIMARY KEY,
    conversation_id CHAR(36) NOT NULL,
    role VARCHAR(20) NOT NULL,
    content MEDIUMTEXT NOT NULL,
    references_json TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_aimsg_conv
        FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE,
    INDEX idx_aimsg_conv_created (conversation_id, created_at)
) ENGINE=InnoDB;
