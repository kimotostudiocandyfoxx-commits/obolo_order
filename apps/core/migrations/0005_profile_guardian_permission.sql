-- Face under 18 needs the guardian-permission CHECK MARK (self-declared by the member: legal item L4, the lawyer decides if it is enough).
-- Recorded per consent row with timestamp (accepted_at) and consent version (consent_version). Distinct from face_consents.guardian_consent /
-- users.guardian_consent_at, which stay SERVER-SET only (a future guardian flow) and are what opens purchases under 18.
-- A junior-high member with a face wears a mask / animal on the planets: planet_avatar_*.
ALTER TABLE face_consents ADD COLUMN guardian_permission boolean NOT NULL DEFAULT false;
ALTER TABLE users
  ADD COLUMN planet_avatar_kind text,
  ADD COLUMN planet_avatar_id   text,
  ADD CONSTRAINT users_planet_avatar_chk CHECK (
    (planet_avatar_kind IS NULL AND planet_avatar_id IS NULL) OR (planet_avatar_kind IN ('mask', 'animal') AND planet_avatar_id IS NOT NULL));
