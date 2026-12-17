-- Preserve the rule input/output separately from a coach's editable note and final prescription.
CREATE TABLE recommendation (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  gym_id BIGINT UNSIGNED NOT NULL,
  member_id BIGINT UNSIGNED NOT NULL,
  requested_by BIGINT UNSIGNED NOT NULL,
  rule_version VARCHAR(40) NOT NULL,
  input_snapshot JSON NOT NULL,
  result_snapshot JSON NOT NULL,
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_recommend_member_time (member_id, create_time),
  CONSTRAINT fk_recommend_gym FOREIGN KEY (gym_id) REFERENCES gym(id),
  CONSTRAINT fk_recommend_member FOREIGN KEY (member_id) REFERENCES user(id),
  CONSTRAINT fk_recommend_requester FOREIGN KEY (requested_by) REFERENCES user(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE plan ADD recommendation_id BIGINT UNSIGNED NULL,
  ADD CONSTRAINT fk_plan_recommend FOREIGN KEY (recommendation_id) REFERENCES recommendation(id);
