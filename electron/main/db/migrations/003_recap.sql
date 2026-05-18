CREATE TABLE IF NOT EXISTS weekly_recaps (
  week_key TEXT PRIMARY KEY NOT NULL,
  summary_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_weekly_recaps_created ON weekly_recaps(created_at DESC);
