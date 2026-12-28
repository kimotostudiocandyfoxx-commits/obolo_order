/**
 * Profile flags. FACE_PHOTO_ENABLED is OFF until the legal gate (SIGN-OFF L1-L12) is cleared: with it off the photo step only shows the capture / choose UI,
 * the picture stays in memory (an object URL held by the screen) and is dropped on retake / leaving; nothing is uploaded, processed or stored, and the saved profile
 * records only `face: { kind: 'photo', status: 'later' }`.
 */
export const FACE_PHOTO_ENABLED = false;
