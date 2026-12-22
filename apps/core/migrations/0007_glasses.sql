-- glasses for face avatars (8 fixed ids). Required under 18 with a face (enforced by the PUT, it needs the birth), never with a mask / animal.
ALTER TABLE users
  ADD COLUMN glasses_id text,
  ADD CONSTRAINT users_glasses_chk CHECK (glasses_id IS NULL OR glasses_id IN ('round','square','cat','hexagon','heart','star','oval','visor')),
  ADD CONSTRAINT users_glasses_face_chk CHECK (glasses_id IS NULL OR avatar_kind = 'face');
