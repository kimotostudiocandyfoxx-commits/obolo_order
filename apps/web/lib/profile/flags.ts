/**
 * Profile flags. FACE_PHOTO_ENABLED is OFF until the legal gate (SIGN-OFF L1-L12) is cleared: with it off the photo step only shows the capture / choose UI,
 * the picture stays in memory (an object URL held by the screen) and is dropped on retake / leaving; nothing is uploaded, processed or stored, and the saved profile
 * records only `face: { kind: 'photo', status: 'later' }`.
 */
export const FACE_PHOTO_ENABLED = false;

/**
 * The paid photo path's entry (the small plate 「しゃしんで つくる (有料)」 under the animals) is HIDDEN now that the human maker is the way to make a recognisable self (owner 2026-12-27: freeze, hide, decide removal
 * after 3 months of numbers). The code, the flags, the legal gates and the 409 `avatar_already_made` rule stay; members who already have a photo avatar keep it, and a photo job that is still running resumes.
 * `?photoentry=1` on the lab page shows the plate again (tests, comparison).
 */
export const PAID_PHOTO_ENTRY_VISIBLE = false;
