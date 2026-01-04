-- Initial schema for D1 (SQLite) database
-- Run with: wrangler d1 migrations apply gathering-planner --local
-- Then: wrangler d1 migrations apply gathering-planner

CREATE TABLE IF NOT EXISTS event_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  note TEXT,
  availability TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(availability)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Create index on email for faster lookups
CREATE INDEX IF NOT EXISTS idx_event_responses_email ON event_responses(email);

-- Create index on created_at for sorting
CREATE INDEX IF NOT EXISTS idx_event_responses_created_at ON event_responses(created_at);
