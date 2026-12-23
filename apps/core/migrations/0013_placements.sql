-- Stage 3A step 3: the member's placed 3D items on their own planet (PLACEMENT.md §7: moon_placements(owner, spot, item, rot, at), PK (owner, spot)).
-- Schema v2: spot = 's1'..'s8' (the 8 fixed spots round the sofa), rot = turns of 45 degrees 0..7. Only the member's OWN items are stored and drawn in this first release.
-- `item` is a catalogue id; the service validates it (and the limits / budget) against the core's copy of the catalogue, which a test pins to the web's.
CREATE TABLE placements (
  user_id   uuid NOT NULL REFERENCES users(id),
  spot      text NOT NULL,
  item      text NOT NULL,
  rot       smallint NOT NULL DEFAULT 0,
  placed_at timestamptz NOT NULL DEFAULT now(),
  test      boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, spot),
  CONSTRAINT placements_spot_chk CHECK (spot ~ '^s[1-8]$'),
  CONSTRAINT placements_rot_chk CHECK (rot BETWEEN 0 AND 7),
  CONSTRAINT placements_item_chk CHECK (char_length(item) BETWEEN 1 AND 64)
);
-- the version of a member's whole layout, for If-Match (the same rule as the plaza PATCH); no row = version 1, nothing placed
CREATE TABLE placement_state (
  user_id    uuid PRIMARY KEY REFERENCES users(id),
  version    integer NOT NULL DEFAULT 1,
  test       boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
