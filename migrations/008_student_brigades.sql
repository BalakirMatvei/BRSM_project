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
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_student_brigades_tg_id ON student_brigades (tg_id);
