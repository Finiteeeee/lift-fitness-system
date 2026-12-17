-- Keep historical summary rows intact. New sessions persist real sets separately.
ALTER TABLE workout_session
 ADD record_format VARCHAR(16) NOT NULL DEFAULT 'SUMMARY',
 ADD completion_type VARCHAR(16) NULL,
 ADD completed_sets INT NULL,
 ADD planned_sets INT NULL,
 ADD version INT NOT NULL DEFAULT 0,
 ADD last_save_key VARCHAR(64) NULL,
 ADD last_save_hash VARCHAR(64) NULL,
 ADD updated_at DATETIME NULL;
ALTER TABLE action ADD record_mode VARCHAR(20) NOT NULL DEFAULT 'WEIGHT_REPS';
UPDATE action SET record_mode='REPS_ONLY' WHERE equipment IN ('自重','无器械');
UPDATE action SET record_mode='DURATION' WHERE name LIKE '%平板支撑%';
CREATE TABLE workout_set (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 session_id BIGINT UNSIGNED NOT NULL,
 action_id BIGINT UNSIGNED NOT NULL,
 client_set_id VARCHAR(64) NOT NULL,
 set_number INT NOT NULL,
 record_mode VARCHAR(20) NOT NULL,
 weight DECIMAL(8,2) NULL,
 reps INT NULL,
 duration_seconds INT NULL,
 completed BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE KEY uk_session_set(session_id,client_set_id),
 UNIQUE KEY uk_session_action_number(session_id,action_id,set_number),
 CONSTRAINT fk_set_session FOREIGN KEY(session_id) REFERENCES workout_session(id) ON DELETE CASCADE,
 CONSTRAINT fk_set_action FOREIGN KEY(action_id) REFERENCES action(id),
 CONSTRAINT ck_set_number CHECK(set_number BETWEEN 1 AND 99),
 CONSTRAINT ck_set_mode CHECK(record_mode IN ('WEIGHT_REPS','REPS_ONLY','DURATION'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Read-only compatibility view: never copy new sets back into the old summary table.
CREATE VIEW workout_record AS
 SELECT r.id,r.user_id,r.action_id,r.weight,r.reps,r.sets,r.train_date,r.session_id FROM record r
 UNION ALL
 SELECT -CAST(w.id AS SIGNED),s.user_id,w.action_id,
 CASE WHEN w.record_mode='WEIGHT_REPS' THEN COALESCE(w.weight,0) ELSE 0 END,
 COALESCE(w.reps,0),1,DATE(s.completed_at),s.id
 FROM workout_set w JOIN workout_session s ON s.id=w.session_id
 WHERE w.completed=TRUE AND s.status='COMPLETED' AND s.record_format='SET';
