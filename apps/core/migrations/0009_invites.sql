-- Invite-only sign-up: with AUTH_SIGNUP_ENABLED a NEW account needs a valid single-use invite code. Codes are minted by an admin script only
-- (scripts/mint-invites.ts), never by a public endpoint, and stored as an HMAC (the code itself is shown once at minting and not kept).
CREATE TABLE invites (
  id           uuid PRIMARY KEY,
  code_hash    text NOT NULL UNIQUE,
  note         text,
  created_at   timestamptz NOT NULL,
  expires_at   timestamptz,
  used_at      timestamptz,
  used_by      uuid REFERENCES users(id),
  test         boolean NOT NULL,
  CONSTRAINT invites_used_chk CHECK ((used_at IS NULL) = (used_by IS NULL))
);
-- the invite a person typed at "request" time (HMAC; not checked then, so the answer never tells); the account is made at "verify"
ALTER TABLE login_codes ADD COLUMN invite_hash text;
