-- apps/core MC (chat): threads, thread_members (read state + unread), messages, reports (CORE-DESIGN §13, DECISIONS #10).
-- Hand-written. Every row has `test`. Money tables are NOT here (0003 is the money migration, written elsewhere).
-- Rule: a migration is never edited after it has been applied anywhere; add a new numbered file instead.

-- one counter for "something changed in your chats": bumped on every thread_members row a change touches (polling: ETag / since)
CREATE SEQUENCE chat_rev_seq;

CREATE TABLE threads (
  id              uuid PRIMARY KEY,
  type            text NOT NULL,
  name            text,
  -- 1-1: 'minId:maxId' (one thread per pair)
  pair_key        text UNIQUE,
  -- Bati chat: one thread per (user, topic)
  bati_user_id    uuid REFERENCES users(id),
  bati_topic      text,
  created_by      uuid REFERENCES users(id),
  last_message_id uuid,
  last_message_at timestamptz,
  deleted_at      timestamptz,
  test            boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT threads_type_chk  CHECK (type IN ('dm', 'group', 'bati')),
  CONSTRAINT threads_pair_chk  CHECK ((type = 'dm') = (pair_key IS NOT NULL)),
  CONSTRAINT threads_bati_chk  CHECK ((type = 'bati') = (bati_user_id IS NOT NULL AND bati_topic IS NOT NULL)),
  CONSTRAINT threads_name_chk  CHECK (name IS NULL OR char_length(name) BETWEEN 1 AND 40),
  CONSTRAINT threads_group_name_chk CHECK (type <> 'group' OR name IS NOT NULL),
  CONSTRAINT threads_bati_uniq UNIQUE (bati_user_id, bati_topic)
);
CREATE INDEX threads_created_by_idx ON threads (created_by, created_at);

CREATE TABLE thread_members (
  thread_id           uuid NOT NULL REFERENCES threads(id),
  user_id             uuid NOT NULL REFERENCES users(id),
  role                text NOT NULL DEFAULT 'member',
  muted               boolean NOT NULL DEFAULT false,
  joined_at           timestamptz NOT NULL DEFAULT now(),
  -- set when the member left or was removed; the row stays so a poll sees the change and a re-join keeps one row
  left_at             timestamptz,
  -- read state: everything with seq <= last_read_seq is read. unread_count is the denormalised number for the badge.
  last_read_seq       bigint NOT NULL DEFAULT 0,
  last_read_message_id uuid,
  unread_count        integer NOT NULL DEFAULT 0,
  -- unread push rule (at most one per chat per hour): when one was last claimed. Nothing is sent from here.
  last_notified_at    timestamptz,
  rev                 bigint NOT NULL DEFAULT nextval('chat_rev_seq'),
  test                boolean NOT NULL DEFAULT false,
  PRIMARY KEY (thread_id, user_id),
  CONSTRAINT thread_members_role_chk   CHECK (role IN ('member', 'admin')),
  CONSTRAINT thread_members_unread_chk CHECK (unread_count >= 0),
  CONSTRAINT thread_members_read_chk   CHECK (last_read_seq >= 0)
);
CREATE INDEX thread_members_user_idx ON thread_members (user_id, rev);
CREATE INDEX thread_members_user_active_idx ON thread_members (user_id) WHERE left_at IS NULL;

CREATE TABLE messages (
  id         uuid PRIMARY KEY,
  -- strictly increasing: the order and the cursor of everything (ids are random inside one millisecond)
  seq        bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  thread_id  uuid NOT NULL REFERENCES threads(id),
  -- null = Bati or the system
  sender_id  uuid REFERENCES users(id),
  kind       text NOT NULL,
  text       text,
  -- an image / voice file is a row of the existing media table (stored once); a work message points at the work, never copies it
  media_id   uuid REFERENCES media(id) ON DELETE SET NULL,
  seconds    integer,
  work_id    uuid REFERENCES works(id) ON DELETE SET NULL,
  -- opaque JSON for the web (2D image: mouth / expression fields); size-bounded by the API
  meta       jsonb NOT NULL DEFAULT '{}'::jsonb,
  idem_key   text,
  idem_hash  text,
  -- a tombstone (sender deleted it): content columns are cleared
  deleted_at timestamptz,
  test       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT messages_kind_chk    CHECK (kind IN ('text', 'image', 'voice', 'work', 'system')),
  CONSTRAINT messages_text_chk    CHECK (text IS NULL OR char_length(text) <= 2000),
  CONSTRAINT messages_seconds_chk CHECK (seconds IS NULL OR seconds BETWEEN 1 AND 180),
  CONSTRAINT messages_meta_chk    CHECK (jsonb_typeof(meta) = 'object'),
  CONSTRAINT messages_tomb_chk    CHECK (deleted_at IS NULL OR (text IS NULL AND media_id IS NULL AND work_id IS NULL AND seconds IS NULL AND meta = '{}'::jsonb))
);
CREATE INDEX messages_thread_seq_idx ON messages (thread_id, seq);
CREATE INDEX messages_sender_created_idx ON messages (sender_id, created_at);
CREATE INDEX messages_created_idx ON messages (created_at);
-- one message per (thread, sender, key): a retried send returns the first one
CREATE UNIQUE INDEX messages_idem_idx ON messages (thread_id, sender_id, idem_key) WHERE idem_key IS NOT NULL;

CREATE TABLE reports (
  id             uuid PRIMARY KEY,
  -- null after the reporter left OBOLO
  reporter_id    uuid REFERENCES users(id),
  target_user_id uuid REFERENCES users(id),
  thread_id      uuid REFERENCES threads(id) ON DELETE SET NULL,
  message_id     uuid REFERENCES messages(id) ON DELETE SET NULL,
  reason         text NOT NULL,
  detail         text,
  state          text NOT NULL DEFAULT 'open',
  resolved_at    timestamptz,
  test           boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reports_reason_chk CHECK (reason IN ('spam', 'harassment', 'sexual', 'violence', 'self_harm', 'other')),
  CONSTRAINT reports_state_chk  CHECK (state IN ('open', 'reviewed', 'actioned', 'dismissed')),
  CONSTRAINT reports_detail_chk CHECK (detail IS NULL OR char_length(detail) <= 500)
);
CREATE INDEX reports_state_idx ON reports (state, created_at);
CREATE INDEX reports_reporter_idx ON reports (reporter_id, created_at);
