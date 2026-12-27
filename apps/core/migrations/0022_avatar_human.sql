-- Human maker (design/spec/moon-core/PROFILE-FLOW.md "Human maker", PROFILE-HUMAN-PARTS.md section E): avatar kind 'human' = a person built from parts. The parts are ONE strict, versioned
-- jsonb object (core-types HumanSpec, validated by the profile service against the id lists); the robe colour is member_color, the look is avatar_look (now allowed for 'human' too),
-- the ears are inside the spec (and ears_id is filled in the answer for older clients). Additive and nullable: existing rows and an older web keep working.
-- Needs Deploy core (real) before the web may send / read `humanSpec` (the web asks GET /v1/profile/options first: `humanParts` appears only on a core that has this).
-- (the kind / id / ears / look CHECKs of 0004, 0008 and 0021 are widened to know the new kind; every row that was valid stays valid)
ALTER TABLE users
  ADD COLUMN avatar_human jsonb,
  DROP CONSTRAINT users_avatar_kind_chk,
  DROP CONSTRAINT users_avatar_id_chk,
  DROP CONSTRAINT users_ears_chk,
  DROP CONSTRAINT users_avatar_look_chk,
  ADD CONSTRAINT users_avatar_kind_chk CHECK (avatar_kind IS NULL OR avatar_kind IN ('face', 'mask', 'animal', 'fullmask', 'human')),
  ADD CONSTRAINT users_avatar_id_chk CHECK ((avatar_kind IS NULL AND avatar_id IS NULL) OR (avatar_kind IN ('face', 'human') AND avatar_id IS NULL) OR (avatar_kind IN ('mask', 'animal', 'fullmask') AND avatar_id IS NOT NULL)),
  ADD CONSTRAINT users_ears_chk CHECK (ears_id IS NULL OR (avatar_kind IN ('face', 'human') AND ears_id ~ '^[a-z][a-z-]{1,23}$')),
  ADD CONSTRAINT users_avatar_look_chk CHECK (avatar_look IS NULL OR (avatar_kind IN ('animal', 'human') AND avatar_look IN ('soft', 'normal', 'bold'))),
  ADD CONSTRAINT users_avatar_human_chk CHECK ((avatar_kind = 'human') = (avatar_human IS NOT NULL) AND (avatar_human IS NULL OR jsonb_typeof(avatar_human) = 'object'));
