-- apps/core: core-native login (email one-time code first; a passkey is a later extra row in auth_identities, same sessions table).
-- Privacy: the e-mail address itself is NOT stored. Lookup uses HMAC-SHA256(pepper, address); codes are stored as HMAC too; session tokens
-- as SHA-256. Never edit after applying: add a new numbered file. Every row carries `test` (true in the core-test database).

-- who can log in as which user. kind 'email': identifier_hash = HMAC of the normalised address. kind 'passkey' (later): credential id hash.
CREATE TABLE auth_identities (
  id              uuid PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users(id),
  kind            text NOT NULL,
  identifier_hash text NOT NULL,
  test            boolean NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_identities_kind_chk CHECK (kind IN ('email', 'passkey')),
  CONSTRAINT auth_identities_uq UNIQUE (kind, identifier_hash)
);
CREATE INDEX auth_identities_user_idx ON auth_identities (user_id);

-- one row per code sent (also when no mail was sent for an unknown address, so rate limits behave the same for every address)
CREATE TABLE login_codes (
  id          uuid PRIMARY KEY,
  email_hash  text NOT NULL,
  code_hash   text NOT NULL,
  ip_hash     text,
  attempts    integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  test        boolean NOT NULL,
  CONSTRAINT login_codes_attempts_chk CHECK (attempts >= 0)
);
CREATE INDEX login_codes_email_idx ON login_codes (email_hash, created_at DESC);
CREATE INDEX login_codes_ip_idx ON login_codes (ip_hash, created_at DESC) WHERE ip_hash IS NOT NULL;

CREATE TABLE sessions (
  token_hash   text PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id),
  method       text NOT NULL,
  created_at   timestamptz NOT NULL,
  expires_at   timestamptz NOT NULL,
  last_used_at timestamptz,
  revoked_at   timestamptz,
  test         boolean NOT NULL,
  CONSTRAINT sessions_method_chk CHECK (method IN ('email_code', 'passkey'))
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
