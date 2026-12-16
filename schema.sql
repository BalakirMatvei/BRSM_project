CREATE TABLE IF NOT EXISTS profiles (
    tg_id INTEGER PRIMARY KEY,
    full_name TEXT NOT NULL,
    course INTEGER NOT NULL CHECK (course BETWEEN 1 AND 4),
    group_name TEXT NOT NULL,
    faculty TEXT NOT NULL,
    brsm_ticket TEXT NOT NULL CHECK (length(brsm_ticket) = 6 AND brsm_ticket NOT GLOB '*[^0-9]*'),
    phone TEXT NOT NULL,
    login TEXT,
    password_hash TEXT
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
