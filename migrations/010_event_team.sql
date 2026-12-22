ALTER TABLE event_signups ADD COLUMN added_by INTEGER;

CREATE INDEX IF NOT EXISTS idx_event_signups_added_by ON event_signups (added_by, event_id);
