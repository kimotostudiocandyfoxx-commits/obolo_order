-- Person oshi (owner 2026-12-29): a member can oshi (follow, one direction) another member, besides the genre oshi. The oshi person's works then appear around My Jupiter / My Mercury and in
-- Saturn's home feed like a friend's. The person is NOT told, nothing counts followers, there is no list of "who oshis me". Additive: one new table. Needs Deploy core (real) before the web may call
-- /v1/me/oshi/people* and read `relation` in /v1/me/around.
CREATE TABLE member_oshi (
  user_id    uuid NOT NULL REFERENCES users(id),
  oshi_id    uuid NOT NULL REFERENCES users(id),
  test       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, oshi_id),
  CONSTRAINT member_oshi_self_chk CHECK (user_id <> oshi_id)
);
-- only the owner of the row ever reads it by user_id (the PK); the reverse lookup (who oshis X) is used by account deletion only
CREATE INDEX member_oshi_oshi_idx ON member_oshi (oshi_id);
-- the list (newest added first, stable, paged) and the 10-minute rate count read one member's rows in this order: one index range scan, up to 8888 rows per member
CREATE INDEX member_oshi_user_new_idx ON member_oshi (user_id, created_at DESC, oshi_id DESC);
