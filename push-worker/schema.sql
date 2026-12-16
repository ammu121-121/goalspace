CREATE TABLE IF NOT EXISTS push_subscriptions (
  device_id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS push_jobs (
  job_id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  item_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  tag TEXT NOT NULL,
  section TEXT NOT NULL,
  trigger_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_push_jobs_trigger
  ON push_jobs (trigger_at_ms);

CREATE INDEX IF NOT EXISTS idx_push_jobs_device
  ON push_jobs (device_id);

CREATE TABLE IF NOT EXISTS push_receipts (
  receipt_id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  item_id TEXT NOT NULL,
  delivered_at TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_push_receipts_device
  ON push_receipts (device_id, delivered_at);

CREATE INDEX IF NOT EXISTS idx_push_receipts_delivered
  ON push_receipts (delivered_at);

CREATE TABLE IF NOT EXISTS push_affirmation_configs (
  device_id TEXT PRIMARY KEY,
  notifications_enabled INTEGER NOT NULL DEFAULT 1,
  affirmations_paused INTEGER NOT NULL DEFAULT 0,
  window_start TEXT NOT NULL DEFAULT '08:00',
  window_end TEXT NOT NULL DEFAULT '22:00',
  interval_minutes INTEGER NOT NULL DEFAULT 60,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  timezone_offset_minutes INTEGER NOT NULL DEFAULT 0,
  active_affirmations_json TEXT NOT NULL DEFAULT '[]',
  date_overrides_json TEXT NOT NULL DEFAULT '[]',
  cycle_index INTEGER NOT NULL DEFAULT 0,
  last_scheduled_date TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
