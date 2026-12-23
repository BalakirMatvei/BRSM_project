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
