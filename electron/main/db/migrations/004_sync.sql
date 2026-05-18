-- BYO sync: column metadata + persisted sync cursor + unresolved merge queue

ALTER TABLE tasks ADD COLUMN device_id TEXT;

ALTER TABLE task_sessions ADD COLUMN device_id TEXT;
ALTER TABLE task_sessions ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
ALTER TABLE task_sessions ADD COLUMN updated_at INTEGER;

ALTER TABLE reflections ADD COLUMN device_id TEXT;
ALTER TABLE reflections ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
ALTER TABLE reflections ADD COLUMN updated_at INTEGER;

CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conflicts (
  id TEXT PRIMARY KEY NOT NULL,
  table_name TEXT NOT NULL,
  row_id TEXT NOT NULL,
  local_row_json TEXT NOT NULL,
  remote_row_json TEXT NOT NULL,
  detected_at INTEGER NOT NULL,
  resolved_at INTEGER,
  resolution TEXT
);

CREATE INDEX IF NOT EXISTS idx_tasks_dirty ON tasks(dirty);
CREATE INDEX IF NOT EXISTS idx_task_sessions_dirty ON task_sessions(dirty);
CREATE INDEX IF NOT EXISTS idx_reflections_dirty ON reflections(dirty);

CREATE INDEX IF NOT EXISTS idx_conflicts_unresolved ON conflicts(detected_at) WHERE resolved_at IS NULL;
