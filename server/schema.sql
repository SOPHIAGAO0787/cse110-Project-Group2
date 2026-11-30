PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS user_progress (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  shop_coins INTEGER NOT NULL DEFAULT 200 CHECK (shop_coins >= 0),
  bonus_coins INTEGER NOT NULL DEFAULT 0 CHECK (bonus_coins BETWEEN 0 AND 50),
  tutorial_done INTEGER NOT NULL DEFAULT 0 CHECK (tutorial_done IN (0, 1)),
  map_stars TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(map_stars)),
  tower_levels TEXT NOT NULL DEFAULT '{"circle":0}' CHECK (json_valid(tower_levels)),
  revision INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Only a hash of the random session cookie is kept in the database.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_id ON sessions(user_id);
