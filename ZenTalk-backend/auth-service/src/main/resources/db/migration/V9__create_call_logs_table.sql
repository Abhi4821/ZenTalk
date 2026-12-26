-- Audio call history (used by audio-service). Skipped when Hibernate already created it.
CREATE TABLE IF NOT EXISTS call_logs
(
    id BIGINT NOT NULL AUTO_INCREMENT,
    room_id VARCHAR(100) NOT NULL,
    caller_id BIGINT,
    receiver_id BIGINT,
    status VARCHAR(30),
    end_reason VARCHAR(50),
    started_at DATETIME(6),
    connected_at DATETIME(6),
    ended_at DATETIME(6),
    duration_seconds BIGINT,
    PRIMARY KEY (id),
    UNIQUE KEY uk_call_logs_room (room_id),
    KEY idx_call_logs_status (status),
    CONSTRAINT fk_call_logs_caller FOREIGN KEY (caller_id) REFERENCES users(id),
    CONSTRAINT fk_call_logs_receiver FOREIGN KEY (receiver_id) REFERENCES users(id)
);
