CREATE TABLE IF NOT EXISTS profiles (
    tg_id INTEGER PRIMARY KEY,
    full_name TEXT NOT NULL,
    course INTEGER NOT NULL CHECK (course BETWEEN 1 AND 5),
    group_name TEXT NOT NULL,
    faculty TEXT NOT NULL,
    brsm_ticket TEXT NOT NULL CHECK (length(brsm_ticket) = 6 AND brsm_ticket NOT GLOB '*[^0-9]*'),
    phone TEXT NOT NULL,
    birth_date TEXT,
    login TEXT,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'organizer', 'admin')),
    can_notify INTEGER NOT NULL DEFAULT 0,
    notify_blocked INTEGER NOT NULL DEFAULT 0,
    consent_at TEXT,
    created_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_brsm_ticket
    ON profiles (brsm_ticket);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_login
    ON profiles (login);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    tg_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_tg_id
    ON sessions (tg_id);

CREATE TABLE IF NOT EXISTS login_attempts (
    login TEXT PRIMARY KEY,
    failed_count INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS activity_stats (
    tg_id INTEGER PRIMARY KEY,
    attended INTEGER NOT NULL DEFAULT 0,
    streak INTEGER NOT NULL DEFAULT 0,
    volunteer INTEGER NOT NULL DEFAULT 0,
    invited INTEGER NOT NULL DEFAULT 0,
    featured TEXT
);

CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    ends_at TEXT,
    capacity INTEGER,
    kind TEXT NOT NULL DEFAULT 'event' CHECK (kind IN ('event', 'volunteer')),
    direction TEXT,
    status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'cancelled')),
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS event_signups (
    event_id INTEGER NOT NULL,
    tg_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    added_by INTEGER,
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
CREATE INDEX IF NOT EXISTS idx_event_signups_added_by ON event_signups (added_by, event_id);
CREATE TABLE IF NOT EXISTS admin_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_tg_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    object_type TEXT NOT NULL,
    object_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key TEXT NOT NULL,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (bucket_key, window_start)
);

CREATE TABLE IF NOT EXISTS anonymous_stats (
    metric TEXT PRIMARY KEY,
    value INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_created_at ON admin_audit (created_at);
CREATE INDEX IF NOT EXISTS idx_event_signups_created_at ON event_signups (created_at);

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

CREATE TABLE IF NOT EXISTS bot_cache (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bot_user_state (
    tg_id INTEGER NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (tg_id, key)
);

CREATE TABLE IF NOT EXISTS student_brigades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tg_id INTEGER NOT NULL,
    direction TEXT NOT NULL,
    brigade_name TEXT NOT NULL,
    workplace TEXT NOT NULL,
    position TEXT NOT NULL,
    started_on TEXT NOT NULL,
    ended_on TEXT NOT NULL,
    days INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_by INTEGER,
    reviewed_at TEXT,
    reject_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_student_brigades_tg_id ON student_brigades (tg_id);

CREATE TABLE IF NOT EXISTS activity_points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tg_id INTEGER NOT NULL,
    points INTEGER NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    awarded_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_activity_points_tg_id ON activity_points (tg_id);

CREATE TABLE IF NOT EXISTS daily_promo_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS promo_code_redemptions (
    promo_id INTEGER NOT NULL,
    tg_id INTEGER NOT NULL,
    redeemed_at TEXT NOT NULL,
    PRIMARY KEY (promo_id, tg_id)
);

CREATE INDEX IF NOT EXISTS idx_promo_code_redemptions_tg_id ON promo_code_redemptions (tg_id);
