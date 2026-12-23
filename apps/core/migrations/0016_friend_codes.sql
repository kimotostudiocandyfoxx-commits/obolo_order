-- Becoming ダチ (stage 4A): a member shows a short one-time friend code, the other types it, and both are mutual friends at once.
-- Stored as an HMAC (like invites): the code itself is shown once to its owner and not kept. One live code per member (a new one retires the old).
CREATE TABLE friend_codes (
  id          uuid PRIMARY KEY,
  owner_id    uuid NOT NULL REFERENCES users(id),
  code_hash   text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  used_by     uuid REFERENCES users(id),
  test        boolean NOT NULL,
  CONSTRAINT friend_codes_used_chk CHECK ((used_at IS NULL) = (used_by IS NULL))
);
CREATE INDEX friend_codes_owner_idx ON friend_codes (owner_id, created_at DESC);
