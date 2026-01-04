-- Add reactions column to event_responses table
-- Run with: wrangler d1 migrations apply gathering-planner --local
-- Then: wrangler d1 migrations apply gathering-planner

-- Add reactions column with default empty JSON object
-- Note: SQLite doesn't support CHECK constraints in ALTER TABLE, so we rely on application-level validation
ALTER TABLE event_responses ADD COLUMN reactions TEXT DEFAULT '{}';

-- Backfill existing rows with empty reactions object
UPDATE event_responses SET reactions = '{}' WHERE reactions IS NULL;

