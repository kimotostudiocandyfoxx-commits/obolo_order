-- ダチのみ (friends_only): ONE per-user switch, default off, forced on for under-15 at read time (never stored as forced).
-- Replaces the text column plaza_lock ('open' | 'friends') of 0000_init: same meaning, clearer name and type.
ALTER TABLE users ADD COLUMN friends_only boolean NOT NULL DEFAULT false;
UPDATE users SET friends_only = (plaza_lock = 'friends');
ALTER TABLE users DROP CONSTRAINT users_plaza_lock_chk;
ALTER TABLE users DROP COLUMN plaza_lock;
