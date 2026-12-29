-- Saturn (voice planet) Phase 1: a voice carries the poster's genre (SATURN-GENRES.md, SATURN-DESIGN Q3). Additive and nullable: art, songs and every older row keep NULL.
-- The 8 ids are stable (food, pet, vent, retire, fan, game, murmur, voiceplay); the words are display data on the web. Only a voice may carry a genre.
-- The API makes it required for voice (default 'murmur'); the database only guards the vocabulary and the kind. Needs Deploy core (real) before the web may send / read `genre`.
ALTER TABLE works
  ADD COLUMN genre text,
  ADD CONSTRAINT works_genre_chk CHECK (genre IS NULL OR genre IN ('food', 'pet', 'vent', 'retire', 'fan', 'game', 'murmur', 'voiceplay')),
  ADD CONSTRAINT works_genre_kind_chk CHECK (genre IS NULL OR kind = 'voice');
-- the Saturn feed reads recent voices (posted within 88 h) by genre
CREATE INDEX works_voice_feed_idx ON works (posted_at DESC) WHERE kind = 'voice' AND posted_at IS NOT NULL AND deleted_at IS NULL AND taken_back_at IS NULL;
