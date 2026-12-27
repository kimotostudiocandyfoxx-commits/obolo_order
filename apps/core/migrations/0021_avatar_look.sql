-- Phase D (default profile): an animal avatar has a look (ふんわり soft / ふつう normal / きりっと bold). The animal is avatar_id (kind 'animal'), the colour is member_color.
-- Additive and nullable: existing rows and an older web keep working (NULL = ふつう). Needs Deploy core (real) before the web may send / read `avatarLook`.
ALTER TABLE users
  ADD COLUMN avatar_look text,
  ADD CONSTRAINT users_avatar_look_chk CHECK (avatar_look IS NULL OR (avatar_kind = 'animal' AND avatar_look IN ('soft', 'normal', 'bold')));
