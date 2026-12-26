-- Times are milliseconds since 1970 (UTC), the same as in the browser.
-- When an account is deleted in auth-service, the database removes its messages too.
CREATE TABLE IF NOT EXISTS chat_files (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    owner_pk BIGINT NOT NULL,
    name VARCHAR(200) NOT NULL,
    type VARCHAR(100) NOT NULL,
    size BIGINT NOT NULL,
    created_at BIGINT NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_chat_files_owner FOREIGN KEY (owner_pk) REFERENCES users(id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE IF NOT EXISTS chat_messages (
    id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    sender_pk BIGINT NOT NULL,
    receiver_pk BIGINT NOT NULL,
    kind VARCHAR(10) NOT NULL,
    text TEXT NULL,
    reply_to VARCHAR(64) NULL,
    lat DOUBLE NULL,
    lng DOUBLE NULL,
    file_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    created_at BIGINT NOT NULL,
    changed_at BIGINT NOT NULL,
    delivered_at BIGINT NULL,
    read_at BIGINT NULL,
    edited BOOLEAN NOT NULL DEFAULT FALSE,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    sender_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    receiver_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    sender_reaction VARCHAR(16) NULL,
    receiver_reaction VARCHAR(16) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_chat_messages_file (file_id),
    KEY idx_chat_messages_sender (sender_pk, changed_at),
    KEY idx_chat_messages_receiver (receiver_pk, changed_at),
    CONSTRAINT fk_chat_messages_sender FOREIGN KEY (sender_pk) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_messages_receiver FOREIGN KEY (receiver_pk) REFERENCES users(id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
