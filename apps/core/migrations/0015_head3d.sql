-- Stage 3B: the member's own 3D head, made in the background from the FINISHED figure (never from the photo, which this job never sees).
-- Only finished files are stored (media rows + head_assets tiers R / M / S / card); this table holds state, cost and counters only.
ALTER TABLE users
  ADD COLUMN head3d_version integer,
  -- {keys: {r, m, s, card}, fit: {s, dy}, colours: {skin, hair}}: what the DTOs need without a join (ring and chat list many members)
  ADD COLUMN head3d jsonb;

CREATE TABLE head3d_jobs (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id),
  state       text NOT NULL DEFAULT 'queued',
  error_code  text,
  attempts    smallint NOT NULL DEFAULT 0,
  -- what the providers charged (from their cost fields), in hundredths of a yen
  cost_cents  integer NOT NULL DEFAULT 0,
  ears_id     text NOT NULL,
  figure_version integer,
  route       text,
  seconds     real,
  version     integer,
  idem_key    text,
  test        boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  started_at  timestamptz,
  finished_at timestamptz,
  CONSTRAINT head3d_jobs_state_chk CHECK (state IN ('queued', 'running', 'ready', 'failed'))
);
CREATE INDEX head3d_jobs_user_idx ON head3d_jobs (user_id, created_at DESC);
CREATE UNIQUE INDEX head3d_jobs_idem_idx ON head3d_jobs (user_id, idem_key) WHERE idem_key IS NOT NULL;
-- at most ONE queued/running job per member, enforced by the database
CREATE UNIQUE INDEX head3d_jobs_one_live_idx ON head3d_jobs (user_id) WHERE state IN ('queued', 'running');
