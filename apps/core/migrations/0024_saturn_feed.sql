-- Saturn Phase 1 (My Saturn): the viewer's followed genres (推し) and the voices the viewer already heard or skipped (orb feed, SATURN-DESIGN §b3/§d1).
-- No counts, no likes, no ranking fields. Additive: two new tables. Needs Deploy core (real) before the web may call /v1/planets/saturn/* and /v1/me/saturn/oshi-genres.
CREATE TABLE saturn_oshi_genres (
  user_id    uuid NOT NULL REFERENCES users(id),
  genre      text NOT NULL,
  test       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, genre),
  CONSTRAINT saturn_oshi_genres_genre_chk CHECK (genre IN ('food', 'pet', 'vent', 'retire', 'fan', 'game', 'murmur', 'voiceplay'))
);

CREATE TABLE saturn_seen (
  user_id uuid NOT NULL REFERENCES users(id),
  work_id uuid NOT NULL REFERENCES works(id),
  action  text NOT NULL,
  test    boolean NOT NULL DEFAULT false,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, work_id),
  CONSTRAINT saturn_seen_action_chk CHECK (action IN ('heard', 'skipped'))
);
-- the 88 h window of a heard voice is computed from the work's posted_at; rows older than that are dead weight and are swept by seen_at
CREATE INDEX saturn_seen_at_idx ON saturn_seen (seen_at);

-- a kept voice is a collect row of kind 'voice' (Bluena 0012 allowed art, song and image only). Same constraint name, one more word; no row changes.
ALTER TABLE collects DROP CONSTRAINT collects_kind_chk;
ALTER TABLE collects ADD CONSTRAINT collects_kind_chk CHECK (kind IN ('art', 'song', 'voice', 'image'));
