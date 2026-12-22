-- apps/core: profile write (name, birth year-month, member colour, robe style, avatar choice, face-photo consent record).
-- Design: design/spec/moon-core/PROFILE-CONTRACT.md. Never edit after applying: add a new numbered file.
-- Reuses users.member_color (0000_init). Birth is stored as year (birth_year, already there) + month ONLY; the day is never asked or stored,
-- and birth data is never returned to any client (the age tier is derived at read time).
ALTER TABLE users
  ADD COLUMN birth_month          smallint,
  ADD COLUMN robe_style           text,
  ADD COLUMN avatar_kind          text,
  ADD COLUMN avatar_id            text,
  -- set ONLY by a future guardian flow (never by the member's own PUT); under 18 buying/selling needs it
  ADD COLUMN guardian_consent_at  timestamptz,
  -- first successful PUT /v1/me/profile; after this the old login's name no longer overwrites display_name
  ADD COLUMN profile_completed_at timestamptz,
  ADD CONSTRAINT users_birth_month_chk  CHECK (birth_month IS NULL OR (birth_month BETWEEN 1 AND 12 AND birth_year IS NOT NULL)),
  ADD CONSTRAINT users_robe_style_chk   CHECK (robe_style IS NULL OR robe_style IN ('whitish', 'full')),
  ADD CONSTRAINT users_avatar_kind_chk  CHECK (avatar_kind IS NULL OR avatar_kind IN ('face', 'mask', 'animal')),
  -- a mask/animal has an id, a face has none, nothing chosen has neither
  ADD CONSTRAINT users_avatar_id_chk    CHECK ((avatar_kind IS NULL AND avatar_id IS NULL) OR (avatar_kind = 'face' AND avatar_id IS NULL) OR (avatar_kind IN ('mask', 'animal') AND avatar_id IS NOT NULL));

-- the consent record for the face photo, append-only (one row per acceptance; later changes add rows, nothing is edited).
-- No photo, no hash of a photo and no face data is stored anywhere in the core by this migration.
CREATE TABLE face_consents (
  id                uuid PRIMARY KEY,
  user_id           uuid NOT NULL REFERENCES users(id),
  consent_version   text NOT NULL,
  accepted_at       timestamptz NOT NULL,
  -- true only when the guardian consent was recorded at that time (set by the server, not by the client)
  guardian_consent  boolean NOT NULL DEFAULT false,
  test              boolean NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT face_consents_version_chk CHECK (char_length(consent_version) BETWEEN 1 AND 32)
);
CREATE INDEX face_consents_user_idx ON face_consents (user_id, accepted_at DESC);
