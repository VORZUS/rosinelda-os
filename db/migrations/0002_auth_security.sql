CREATE TABLE auth_attempt_limits (
  bucket_hash BLOB PRIMARY KEY CHECK (length(bucket_hash) = 32),
  window_started_at INTEGER NOT NULL
    CHECK (window_started_at BETWEEN 0 AND 253402300799999),
  attempt_count INTEGER NOT NULL CHECK (attempt_count BETWEEN 1 AND 100),
  locked_until INTEGER
    CHECK (locked_until BETWEEN 0 AND 253402300799999),
  updated_at INTEGER NOT NULL
    CHECK (updated_at BETWEEN 0 AND 253402300799999)
) STRICT;

CREATE INDEX ix_auth_attempt_limits_updated
  ON auth_attempt_limits(updated_at);

CREATE TRIGGER users_preserve_last_admin
BEFORE UPDATE OF role, active ON users
WHEN OLD.role = 'ADMIN' AND OLD.active = 1
  AND (NEW.role <> 'ADMIN' OR NEW.active = 0)
  AND NOT EXISTS (
    SELECT 1 FROM users
    WHERE id <> OLD.id AND role = 'ADMIN' AND active = 1
  )
BEGIN
  SELECT RAISE(ABORT, 'cannot_disable_last_active_admin');
END;

CREATE TRIGGER users_revoke_sessions_after_security_change
AFTER UPDATE OF role, active ON users
WHEN OLD.role <> NEW.role OR OLD.active <> NEW.active
BEGIN
  UPDATE sessions
  SET revoked_at = MAX(
    created_at,
    CAST(strftime('%s', 'now') AS INTEGER) * 1000
  )
  WHERE user_id = NEW.id AND revoked_at IS NULL;
END;
