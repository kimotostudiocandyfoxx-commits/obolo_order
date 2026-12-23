-- Owner-supplied photo consent (legal check finished 2026-12): the member ticks TWO boxes before the camera opens ("I am 18 or older and agree that my face is processed
-- once for this avatar and erased right after" / "the face is my own"). The record says WHICH text version was shown and that both boxes were ticked.
-- Append-only like the rest of face_consents; holds no photo and no face data. Older rows keep NULL / false: they never open the photo route (consent is asked again).
ALTER TABLE face_consents
  ADD COLUMN photo_consent_version text,
  ADD COLUMN adult_confirmed       boolean NOT NULL DEFAULT false,
  ADD COLUMN own_face_confirmed    boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT face_consents_photo_version_chk CHECK (photo_consent_version IS NULL OR char_length(photo_consent_version) BETWEEN 1 AND 40);
