-- Stage 5C: account lifecycle, safety and admin basics. Never edit after applying: add a new numbered file.
-- Privacy: still no e-mail address stored in the clear. `email_hint` is a masked form ("t***@e***.com") only so the member (and the admin)
-- can recognise WHICH address an account uses; it cannot be turned back into the address.

-- an account can be suspended by an admin; a deleted account is first soft-deleted, then purged (src/account/delete.ts)
ALTER TABLE users DROP CONSTRAINT users_status_chk;
ALTER TABLE users ADD CONSTRAINT users_status_chk CHECK (status IN ('active', 'suspended', 'deleted'));
ALTER TABLE users ADD COLUMN suspended_at timestamptz;
ALTER TABLE users ADD COLUMN deleted_at   timestamptz;
ALTER TABLE users ADD COLUMN purged_at    timestamptz;
CREATE INDEX users_purge_idx ON users (deleted_at) WHERE status = 'deleted';

ALTER TABLE auth_identities ADD COLUMN email_hint text;
-- a coarse device label ("iPad / Safari") for the session list, and the time the member last proved they own the address again
ALTER TABLE sessions ADD COLUMN device   text;
ALTER TABLE sessions ADD COLUMN reauth_at timestamptz;
ALTER TABLE invites ADD COLUMN revoked_at timestamptz;

-- a work can be reported too (messages and people already can: 0002)
ALTER TABLE reports ADD COLUMN work_id uuid REFERENCES works(id) ON DELETE SET NULL;
CREATE INDEX reports_target_idx ON reports (target_user_id) WHERE target_user_id IS NOT NULL;

-- one-time codes for a logged-in member: purpose 'reauth' (prove the address before a dangerous step) and 'email_change' (code sent to the NEW address)
CREATE TABLE account_codes (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id),
  purpose     text NOT NULL,
  -- reauth: HMAC of the member's own address; email_change: HMAC of the new address
  target_hash text NOT NULL,
  target_hint text,
  code_hash   text NOT NULL,
  attempts    integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  test        boolean NOT NULL,
  CONSTRAINT account_codes_purpose_chk CHECK (purpose IN ('reauth', 'email_change')),
  CONSTRAINT account_codes_attempts_chk CHECK (attempts >= 0)
);
CREATE INDEX account_codes_user_idx ON account_codes (user_id, purpose, created_at DESC);

-- lost e-mail recovery: the member proves the NEW address with a code, an admin approves, then the login address is swapped
CREATE TABLE email_recoveries (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id),
  old_hint    text,
  new_hash    text NOT NULL,
  new_hint    text,
  code_hash   text NOT NULL,
  attempts    integer NOT NULL DEFAULT 0,
  state       text NOT NULL DEFAULT 'pending',
  ip_hash     text,
  created_at  timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL,
  verified_at timestamptz,
  decided_at  timestamptz,
  test        boolean NOT NULL,
  CONSTRAINT email_recoveries_state_chk CHECK (state IN ('pending', 'verified', 'approved', 'rejected')),
  CONSTRAINT email_recoveries_attempts_chk CHECK (attempts >= 0)
);
CREATE INDEX email_recoveries_state_idx ON email_recoveries (state, created_at);
CREATE INDEX email_recoveries_user_idx ON email_recoveries (user_id, created_at DESC);

-- what an admin did (and failed admin sign-ins, for the throttle). Holds no e-mail address, no code, no message text.
CREATE TABLE admin_audit (
  id          uuid PRIMARY KEY,
  at          timestamptz NOT NULL,
  action      text NOT NULL,
  target_type text,
  target_id   text,
  detail      jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_hash     text,
  test        boolean NOT NULL,
  CONSTRAINT admin_audit_detail_chk CHECK (jsonb_typeof(detail) = 'object')
);
CREATE INDEX admin_audit_at_idx ON admin_audit (at DESC);
CREATE INDEX admin_audit_fail_idx ON admin_audit (ip_hash, at) WHERE action = 'auth_failed';
