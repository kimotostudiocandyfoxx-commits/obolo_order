/**
 * Where each test chibi's eyes and mouth are, in pixels of the 512x768 art (public/lab/chibi2d/<id>.webp). Hand-measured off a
 * 20-px grid (an automatic finder was tried and was wrong on 4 of 12: scripts/sample-chibi-skin.py says how), and the skin (under the eyes), mouth-surround skin and lip
 * colours are sampled from the picture by that script. In production the same four numbers per person are taken once when the
 * chibi is made (design/spec/moon-core/EXPRESSIVE-CHAT-INVENTORY.md, owner question 4); nothing else here depends on the person.
 *   eye: [leftX, leftY, rightX, rightY] = the iris centres      mouth: [x, y, width] = the painted smile
 */
export type FaceBox = { eye: [number, number, number, number]; mouth: [number, number, number]; skin: string; mskin: string; lip: string };
export const ART = { w: 512, h: 768 } as const;
/** one eye's covering ellipse (art px): the white of the eye plus a little lid */
export const EYE_R = { x: 30, y: 23 } as const;

export const FACE_BOXES: Record<string, FaceBox> = {
  e01: { eye: [217, 184, 299, 186], mouth: [254, 244, 46], skin: '#fcbb8d', mskin: '#fcbf90', lip: '#d3674b' },
  e02: { eye: [217, 211, 299, 213], mouth: [258, 272, 80], skin: '#ac592b', mskin: '#984c23', lip: '#843a1a' },
  e03: { eye: [213, 228, 297, 226], mouth: [256, 291, 45], skin: '#c98a55', mskin: '#462a1d', lip: '#b0603f' },
  e04: { eye: [217, 174, 297, 168], mouth: [262, 232, 69], skin: '#f1a26b', mskin: '#ed9b63', lip: '#bc573f' },
  e05: { eye: [217, 180, 293, 179], mouth: [254, 239, 73], skin: '#f2ad82', mskin: '#f2b487', lip: '#c0654b' },
  e07: { eye: [217, 166, 295, 164], mouth: [260, 224, 65], skin: '#b9683a', mskin: '#ad6137', lip: '#8b4227' },
  e09: { eye: [217, 179, 295, 177], mouth: [256, 236, 69], skin: '#c07146', mskin: '#ab613a', lip: '#cd7361' },
  e10: { eye: [217, 203, 295, 203], mouth: [260, 250, 59], skin: '#f3ad7a', mskin: '#f3af7b', lip: '#c46d47' },
  e11: { eye: [217, 268, 297, 268], mouth: [256, 316, 59], skin: '#db8550', mskin: '#d37b47', lip: '#a5532d' },
  e12: { eye: [215, 183, 293, 182], mouth: [254, 240, 49], skin: '#f4ba8e', mskin: '#f5bb8e', lip: '#c06745' },
  d03: { eye: [211, 173, 292, 174], mouth: [256, 228, 77], skin: '#bd6940', mskin: '#aa5a35', lip: '#97492b' },
  d05: { eye: [213, 236, 297, 236], mouth: [256, 289, 69], skin: '#b76339', mskin: '#9f512e', lip: '#84391f' },
};
export const FRIEND_IDS = Object.keys(FACE_BOXES);
