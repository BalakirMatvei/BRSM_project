CREATE TABLE IF NOT EXISTS user_roles (
    tg_id INTEGER PRIMARY KEY,
    role TEXT NOT NULL DEFAULT 'organizer',
    granted_by INTEGER,
    granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS attendance (
    event_id INTEGER NOT NULL,
    tg_id INTEGER NOT NULL,
    checked_at TEXT NOT NULL,
    checked_by INTEGER NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('qr', 'manual', 'walk_in')),
    PRIMARY KEY (event_id, tg_id)
);

CREATE TABLE IF NOT EXISTS qr_nonces (
    jti TEXT PRIMARY KEY,
    exp INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_qr_nonces_exp ON qr_nonces (exp);

CREATE TABLE IF NOT EXISTS user_achievements (
    tg_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    unlocked_at TEXT NOT NULL,
    seen INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (tg_id, code)
);

CREATE TABLE IF NOT EXISTS admin_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_tg_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    object_type TEXT NOT NULL,
    object_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE events ADD COLUMN kind TEXT NOT NULL DEFAULT 'event';

ALTER TABLE profiles ADD COLUMN created_at TEXT;

INSERT OR IGNORE INTO user_roles (tg_id, role, granted_by, granted_at)
SELECT tg_id, 'organizer', NULL, CURRENT_TIMESTAMP FROM admins WHERE role NOT IN ('admin', 'superadmin');
