-- Entry flow (temple start): the fitting room's robe pattern (ぜんぶ classic / しろ whitish / グラデ ombre / こい deep / よる midnight) of an animal avatar. Same pattern as 0021 (avatar_look).
-- Additive and nullable: existing rows and an older web keep working (NULL = classic). Needs Deploy core (real) before the web may send `avatarRobe` (reading is safe at any time: the field is optional).
-- Deliberately NOT the existing robe_style column (full / whitish, filled for every member and switched on by the 2D code).
ALTER TABLE users
  ADD COLUMN avatar_robe text,
  ADD CONSTRAINT users_avatar_robe_chk CHECK (avatar_robe IS NULL OR (avatar_kind = 'animal' AND avatar_robe IN ('classic', 'whitish', 'ombre', 'deep', 'midnight')));
