-- Cloudflare D1 (SQLite) schema for multi-user Lords Mobile Hell Event Notifier.
-- Tables are also auto-created lazily by cloudflare/db.js on first request.

CREATE TABLE IF NOT EXISTS users (
  chat_id TEXT PRIMARY KEY,
  username TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'vi',
  paused INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL,
  rule_no INTEGER NOT NULL,
  expr TEXT NOT NULL,
  include_json TEXT NOT NULL,
  exclude_json TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (chat_id) REFERENCES users(chat_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rules_chat ON rules(chat_id);

CREATE TABLE IF NOT EXISTS broadcasts (
  post_id INTEGER PRIMARY KEY,
  tasks_json TEXT NOT NULL,
  rewards_json TEXT NOT NULL,
  matched_count INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS unknown_hashes (
  hash TEXT PRIMARY KEY,
  first_post_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
