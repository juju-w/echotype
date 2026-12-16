CREATE TABLE IF NOT EXISTS vaults (
  owner TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS changes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL,
  event_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  UNIQUE(owner,event_id)
);
CREATE INDEX IF NOT EXISTS progress_cursor ON changes(owner,seq);

CREATE TABLE IF NOT EXISTS email_accounts (
  owner TEXT PRIMARY KEY,
  key_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS email_sessions (
  sid TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES email_accounts(owner),
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON email_sessions(expires);
