-- NULL means a pre-migration session: do not fabricate historical names or prescriptions.
ALTER TABLE workout_session ADD plan_snapshot JSON NULL;
CREATE INDEX idx_session_member_status_time ON workout_session(user_id,status,completed_at,id);
