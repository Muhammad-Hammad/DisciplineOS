PRAGMA foreign_keys = ON;

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 25,
  status TEXT NOT NULL DEFAULT 'upcoming',
  category TEXT,
  priority INTEGER NOT NULL DEFAULT 3,
  work_min INTEGER NOT NULL DEFAULT 25,
  short_break_min INTEGER NOT NULL DEFAULT 5,
  long_break_min INTEGER NOT NULL DEFAULT 15,
  pomodoros_until_long INTEGER NOT NULL DEFAULT 4,
  current_pomodoro_index INTEGER NOT NULL DEFAULT 0,
  paused_seconds INTEGER NOT NULL DEFAULT 0,
  repeat_rule TEXT,
  parent_recurring_id TEXT,
  dirty INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER,
  reflection_required INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY(parent_recurring_id) REFERENCES tasks(id)
);

CREATE INDEX idx_tasks_starts ON tasks(starts_at);
CREATE INDEX idx_tasks_status_starts ON tasks(status, starts_at);

CREATE TABLE task_sessions (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  status TEXT NOT NULL,
  notification_sent_at INTEGER,
  FOREIGN KEY(task_id) REFERENCES tasks(id)
);

CREATE INDEX idx_sessions_task_started ON task_sessions(task_id, started_at);

CREATE TABLE reflections (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  body TEXT,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(session_id) REFERENCES task_sessions(id),
  FOREIGN KEY(task_id) REFERENCES tasks(id)
);

CREATE TABLE presence_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  idle_seconds INTEGER NOT NULL
);

CREATE INDEX idx_presence_ts ON presence_log(ts);

CREATE INDEX idx_sessions_incomplete ON task_sessions(status, ended_at);
