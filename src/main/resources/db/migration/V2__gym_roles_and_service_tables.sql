CREATE TABLE gym (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  status TINYINT NOT NULL DEFAULT 1,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO gym (id, name) VALUES (1, 'Lift 健身工作室');

ALTER TABLE `user`
  ADD role VARCHAR(16) NOT NULL DEFAULT 'MEMBER',
  ADD gym_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  ADD real_name VARCHAR(64) NULL,
  ADD fitness_level VARCHAR(20) NOT NULL DEFAULT 'BEGINNER',
  ADD weekly_training_days TINYINT UNSIGNED NULL,
  ADD available_equipment VARCHAR(500) NULL,
  ADD training_limitations VARCHAR(1000) NULL,
  ADD training_phase VARCHAR(32) NULL,
  ADD active_plan_id BIGINT UNSIGNED NULL,
  ADD token_version BIGINT NOT NULL DEFAULT 0,
  ADD update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD CONSTRAINT fk_user_gym FOREIGN KEY (gym_id) REFERENCES gym(id),
  ADD CONSTRAINT ck_user_role CHECK (role IN ('ADMIN','COACH','MEMBER')),
  ADD CONSTRAINT ck_user_training_days CHECK (weekly_training_days BETWEEN 1 AND 7);

ALTER TABLE plan
  ADD source VARCHAR(16) NOT NULL DEFAULT 'DIY',
  ADD creator_id BIGINT UNSIGNED NULL,
  ADD origin_plan_id BIGINT UNSIGNED NULL,
  ADD is_frozen BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE plan SET creator_id = user_id;
ALTER TABLE plan
  ADD CONSTRAINT fk_plan_creator FOREIGN KEY (creator_id) REFERENCES `user`(id),
  ADD CONSTRAINT fk_plan_origin FOREIGN KEY (origin_plan_id) REFERENCES plan(id),
  ADD CONSTRAINT ck_plan_source CHECK (source IN ('DIY','RULE','COACH'));
-- Preserve the existing frontend fallback (latest plan); never invent old session times.
UPDATE `user` u SET active_plan_id = (
  SELECT p.id FROM plan p WHERE p.user_id = u.id ORDER BY p.create_time DESC, p.id DESC LIMIT 1
);
ALTER TABLE `user` ADD CONSTRAINT fk_user_active_plan FOREIGN KEY (active_plan_id) REFERENCES plan(id) ON DELETE SET NULL;

CREATE TABLE coach_member (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gym_id BIGINT UNSIGNED NOT NULL,
  coach_id BIGINT UNSIGNED NOT NULL,
  member_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
  bound_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at DATETIME NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  active_member_id BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status = 'ACTIVE' THEN member_id ELSE NULL END) STORED,
  UNIQUE KEY uk_active_member (active_member_id),
  KEY idx_coach_status (coach_id, status),
  CONSTRAINT fk_binding_gym FOREIGN KEY (gym_id) REFERENCES gym(id),
  CONSTRAINT fk_binding_coach FOREIGN KEY (coach_id) REFERENCES `user`(id),
  CONSTRAINT fk_binding_member FOREIGN KEY (member_id) REFERENCES `user`(id),
  CONSTRAINT fk_binding_creator FOREIGN KEY (created_by) REFERENCES `user`(id),
  CONSTRAINT ck_binding_status CHECK (status IN ('ACTIVE','ENDED')),
  CONSTRAINT ck_binding_people CHECK (coach_id <> member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE plan_push (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gym_id BIGINT UNSIGNED NOT NULL,
  coach_id BIGINT UNSIGNED NOT NULL,
  member_id BIGINT UNSIGNED NOT NULL,
  snapshot_plan_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  coach_note VARCHAR(1000) NULL,
  reject_reason VARCHAR(500) NULL,
  accepted_plan_id BIGINT UNSIGNED NULL,
  sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at DATETIME NULL,
  responded_at DATETIME NULL,
  expires_at DATETIME NULL,
  KEY idx_push_member_status (member_id, status),
  CONSTRAINT fk_push_gym FOREIGN KEY (gym_id) REFERENCES gym(id),
  CONSTRAINT fk_push_coach FOREIGN KEY (coach_id) REFERENCES `user`(id),
  CONSTRAINT fk_push_member FOREIGN KEY (member_id) REFERENCES `user`(id),
  CONSTRAINT fk_push_snapshot FOREIGN KEY (snapshot_plan_id) REFERENCES plan(id),
  CONSTRAINT fk_push_accepted FOREIGN KEY (accepted_plan_id) REFERENCES plan(id),
  CONSTRAINT ck_push_status CHECK (status IN ('PENDING','ACCEPTED','REJECTED','CANCELLED','EXPIRED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE workout_session (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  plan_id BIGINT UNSIGNED NULL,
  started_at DATETIME NOT NULL,
  completed_at DATETIME NULL,
  status VARCHAR(16) NOT NULL,
  request_id VARCHAR(64) NOT NULL,
  UNIQUE KEY uk_session_request (user_id, request_id),
  KEY idx_session_user_time (user_id, completed_at),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES `user`(id),
  CONSTRAINT fk_session_plan FOREIGN KEY (plan_id) REFERENCES plan(id),
  CONSTRAINT ck_session_status CHECK (status IN ('IN_PROGRESS','COMPLETED','CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE record ADD session_id BIGINT UNSIGNED NULL,
  ADD CONSTRAINT fk_record_session FOREIGN KEY (session_id) REFERENCES workout_session(id);
