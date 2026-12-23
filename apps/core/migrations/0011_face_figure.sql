-- Stage 2B: the finished face figure (512x768 + 256x384 webp) of a member, and the generation jobs.
-- Only the finished files are stored (as media rows + head_assets rows, tiers 'fig' / 'figt'); the photo is NEVER stored: it lives in the
-- server's memory during one generation attempt and is discarded right after. figure_jobs holds state, cost and counters, never the photo.
ALTER TABLE users
  ADD COLUMN figure_version   integer,
  ADD COLUMN figure_key       text,
  ADD COLUMN figure_thumb_key text,
  ADD CONSTRAINT users_figure_chk CHECK ((figure_version IS NULL) = (figure_key IS NULL) AND (figure_key IS NULL) = (figure_thumb_key IS NULL));

ALTER TABLE head_assets DROP CONSTRAINT head_assets_tier_chk;
ALTER TABLE head_assets ADD CONSTRAINT head_assets_tier_chk CHECK (tier IN ('R', 'M', 'S', 'card', 'fig', 'figt'));

CREATE TABLE figure_jobs (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id),
  state       text NOT NULL DEFAULT 'generating',
  error_code  text,
  attempts    smallint NOT NULL DEFAULT 0,
  -- what the provider charged (from its cost fields), in hundredths of a yen
  cost_cents  integer NOT NULL DEFAULT 0,
  ears_id     text NOT NULL,
  route       text,
  seconds     real,
  version     integer,
  idem_key    text,
  test        boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CONSTRAINT figure_jobs_state_chk CHECK (state IN ('generating', 'ready', 'failed'))
);
CREATE INDEX figure_jobs_user_idx ON figure_jobs (user_id, created_at DESC);
CREATE UNIQUE INDEX figure_jobs_idem_idx ON figure_jobs (user_id, idem_key) WHERE idem_key IS NOT NULL;
