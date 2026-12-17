CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    ends_at TEXT,
    capacity INTEGER,
    status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'cancelled')),
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS event_signups (
    event_id INTEGER NOT NULL,
    tg_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (event_id, tg_id)
);

CREATE TABLE IF NOT EXISTS admins (
    tg_id INTEGER PRIMARY KEY,
    role TEXT NOT NULL DEFAULT 'organizer'
);

CREATE TABLE IF NOT EXISTS event_reminders (
    event_id INTEGER NOT NULL,
    tg_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (event_id, tg_id, kind)
);

CREATE INDEX IF NOT EXISTS idx_events_starts_at ON events (starts_at);
CREATE INDEX IF NOT EXISTS idx_event_signups_tg_id ON event_signups (tg_id);
