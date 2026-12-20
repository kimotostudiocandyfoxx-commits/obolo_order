-- apps/core M1: users, friendships, blocks, media, works, work_versions, plazas, head_assets, events (CORE-DESIGN §1).
-- Money, chat and collect tables are NOT created here (later milestones). Applied by src/db/migrate.ts (each file once, in name order).
-- Rule: a migration is never edited after it has been applied anywhere; add a new numbered file instead.

CREATE TABLE core_meta (
  key   text PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE users (
  id                   uuid PRIMARY KEY,
  handle               text UNIQUE,
  handle_changed_at    timestamptz,
  display_name         text NOT NULL,
  birth_year           integer,
  plaza_lock           text NOT NULL DEFAULT 'open',
  member_color         text,
  kind                 text NOT NULL DEFAULT 'member',
  status               text NOT NULL DEFAULT 'active',
  current_head_version integer,
  last_seen_at         timestamptz,
  test                 boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_plaza_lock_chk   CHECK (plaza_lock IN ('open', 'friends')),
  CONSTRAINT users_kind_chk         CHECK (kind IN ('member', 'npc', 'test')),
  CONSTRAINT users_status_chk       CHECK (status IN ('active', 'deleted')),
  CONSTRAINT users_color_chk        CHECK (member_color IS NULL OR member_color IN ('sakura','coral','tamago','wakaba','mint','sky','fuji','ruri')),
  CONSTRAINT users_handle_chk       CHECK (handle IS NULL OR handle ~ '^[a-z0-9_]{3,20}$'),
  CONSTRAINT users_birth_year_chk   CHECK (birth_year IS NULL OR (birth_year BETWEEN 1900 AND 2100)),
  -- a test-kind user is always a test row (and only those)
  CONSTRAINT users_test_kind_chk    CHECK (test = (kind = 'test'))
);

CREATE TABLE friendships (
  user_id    uuid NOT NULL REFERENCES users(id),
  friend_id  uuid NOT NULL REFERENCES users(id),
  status     text NOT NULL,
  test       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, friend_id),
  CONSTRAINT friendships_status_chk CHECK (status IN ('requested', 'mutual')),
  CONSTRAINT friendships_self_chk   CHECK (user_id <> friend_id)
);
CREATE INDEX friendships_friend_idx ON friendships (friend_id);

CREATE TABLE blocks (
  blocker_id uuid NOT NULL REFERENCES users(id),
  blocked_id uuid NOT NULL REFERENCES users(id),
  test       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT blocks_self_chk CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_blocked_idx ON blocks (blocked_id);

CREATE TABLE media (
  id          uuid PRIMARY KEY,
  owner_id    uuid NOT NULL REFERENCES users(id),
  kind        text NOT NULL,
  mime        text NOT NULL,
  bytes       bigint NOT NULL,
  sha256      text NOT NULL,
  storage_key text NOT NULL UNIQUE,
  state       text NOT NULL DEFAULT 'pending',
  meta        jsonb NOT NULL DEFAULT '{}'::jsonb,
  test        boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_kind_chk  CHECK (kind IN ('image', 'audio', 'video', 'model')),
  CONSTRAINT media_state_chk CHECK (state IN ('pending', 'ready', 'deleted')),
  CONSTRAINT media_bytes_chk CHECK (bytes >= 0)
);
CREATE INDEX media_owner_idx ON media (owner_id);

-- ONE row per work. The planet is NOT stored: it is derived from kind. "Posted" = posted_at (set once). The 88 h life is computed.
CREATE TABLE works (
  id               uuid PRIMARY KEY,
  owner_id         uuid NOT NULL REFERENCES users(id),
  kind             text NOT NULL,
  title            text NOT NULL,
  cover_media_id   uuid REFERENCES media(id),
  current_version  integer NOT NULL DEFAULT 1,
  tags             text[] NOT NULL DEFAULT '{}'::text[],
  category_id      text,
  posted_at        timestamptz,
  taken_back_at    timestamptz,
  pinned           boolean NOT NULL DEFAULT false,
  price_yen        integer NOT NULL DEFAULT 0,
  check_state      text NOT NULL DEFAULT 'unchecked',
  test             boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  CONSTRAINT works_kind_chk  CHECK (kind IN ('art','voice','song','radio','book','video','model3d','game')),
  CONSTRAINT works_price_chk CHECK (price_yen IN (0, 8)),
  CONSTRAINT works_check_chk CHECK (check_state IN ('unchecked', 'ok', 'held')),
  CONSTRAINT works_title_chk CHECK (char_length(title) <= 120),
  CONSTRAINT works_taken_back_chk CHECK (taken_back_at IS NULL OR posted_at IS NOT NULL)
);
CREATE INDEX works_owner_posted_idx ON works (owner_id, posted_at);
CREATE INDEX works_posted_kind_idx  ON works (kind, posted_at) WHERE posted_at IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE work_versions (
  work_id    uuid NOT NULL REFERENCES works(id),
  version    integer NOT NULL,
  media_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
  origin     jsonb NOT NULL DEFAULT '{}'::jsonb,
  test       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (work_id, version)
);

CREATE TABLE plazas (
  user_id       uuid NOT NULL REFERENCES users(id),
  planet        text NOT NULL,
  rings         jsonb NOT NULL DEFAULT '[]'::jsonb,
  oshi          jsonb NOT NULL DEFAULT '[]'::jsonb,
  form          jsonb,
  version       integer NOT NULL DEFAULT 1,
  last_visit_at timestamptz,
  test          boolean NOT NULL DEFAULT false,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, planet),
  CONSTRAINT plazas_planet_chk  CHECK (planet IN ('jupiter','saturn','mercury','venus','pluto','mars','uranus','neptune')),
  CONSTRAINT plazas_oshi_chk    CHECK (jsonb_typeof(oshi) = 'array' AND jsonb_array_length(oshi) <= 8),
  CONSTRAINT plazas_rings_chk   CHECK (jsonb_typeof(rings) = 'array' AND jsonb_array_length(rings) <= 8),
  CONSTRAINT plazas_version_chk CHECK (version >= 1)
);

CREATE TABLE head_assets (
  user_id  uuid NOT NULL REFERENCES users(id),
  version  integer NOT NULL,
  tier     text NOT NULL,
  media_id uuid REFERENCES media(id),
  fit      jsonb,
  status   text NOT NULL DEFAULT 'ready',
  test     boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, version, tier),
  CONSTRAINT head_assets_tier_chk   CHECK (tier IN ('R', 'M', 'S', 'card')),
  CONSTRAINT head_assets_status_chk CHECK (status IN ('pending', 'ready', 'failed'))
);

CREATE TABLE events (
  id       uuid PRIMARY KEY,
  at       timestamptz NOT NULL DEFAULT now(),
  actor_id uuid,
  type     text NOT NULL,
  ref      text,
  data     jsonb NOT NULL DEFAULT '{}'::jsonb,
  test     boolean NOT NULL DEFAULT false
);
CREATE INDEX events_type_at_idx ON events (type, at);
