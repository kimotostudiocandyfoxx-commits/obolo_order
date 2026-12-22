-- Owner decisions: junior high chooses FULL-FACE masks only (kind 'fullmask'); every face avatar has glasses (id from 0007 + how they are worn)
-- and animal ears (an animal id). planet_avatar_* (0005) is SUPERSEDED (junior high has no face any more): the columns stay, nothing writes them.
ALTER TABLE users DROP CONSTRAINT users_avatar_kind_chk;
ALTER TABLE users DROP CONSTRAINT users_avatar_id_chk;
ALTER TABLE users
  ADD COLUMN glasses_wear text,
  ADD COLUMN ears_id      text,
  ADD CONSTRAINT users_avatar_kind_chk  CHECK (avatar_kind IS NULL OR avatar_kind IN ('face', 'mask', 'animal', 'fullmask')),
  ADD CONSTRAINT users_avatar_id_chk    CHECK ((avatar_kind IS NULL AND avatar_id IS NULL) OR (avatar_kind = 'face' AND avatar_id IS NULL) OR (avatar_kind IN ('mask', 'animal', 'fullmask') AND avatar_id IS NOT NULL)),
  ADD CONSTRAINT users_glasses_wear_chk CHECK (glasses_wear IS NULL OR (glasses_wear IN ('eyes', 'forehead') AND avatar_kind = 'face')),
  ADD CONSTRAINT users_ears_chk         CHECK (ears_id IS NULL OR (avatar_kind = 'face' AND ears_id ~ '^[a-z][a-z-]{1,23}$'));
UPDATE users SET planet_avatar_kind = NULL, planet_avatar_id = NULL;
