// ANIMAL V3 face table (design/spec/moon-core/ANIMAL-RIG.md "Rebuild v3"): every value comes from the ORIGINAL art of that animal (profile-default/<a>.webp, fox = a3d-refs/fox-front.jpg), in HEAD-WIDTH units:
// origin = face centre on the eye line, u = right (+x seen from the front), dy = DOWN from the eye line. faceTable.json = art scale, eye row, head width (scripts/profileart/v3/measure-face.mjs + build-face-table.mjs);
// frame.json = the sunglasses, measured sub-pixel (measure-frame.py + build-frame-atlas.py); marks (swirl, blush ellipse, moon, petals, spiral, lashes, mouth) = public/animal3d-v3/marks/<a>.marks.json (extract-marks.mjs). Nothing is copied between animals.
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { StoryCharacterId } from '@/lib/animal3d-rig/story';
import FRAME from './frame.json';
import T from './faceTable.json';
import type { FrameSpec } from './glassesV3';
/** the nine v3 animals: the 8 choosable ones plus the story fox (fox is NOT in PROFILE_ANIMAL_IDS) */
export type V3AnimalId = ProfileAnimalId | StoryCharacterId;
export const V3_ANIMALS = ['wolf', 'dog', 'cat', 'rabbit', 'hamster', 'koala', 'deer', 'sheep', 'fox'] as const satisfies readonly V3AnimalId[];
export type FaceSpec = {
  /** art scale: px per model unit (body 1.0 tall = feet to ear tip), feet row, eye row px, head width px at the eye row, face centre x px */
  art: { pxPerUnit: number; feetY: number; eyeY: number; hw: number; cx: number };
  /** the lenses as the frame is built (head widths: centre +-du, dy, radius) */ lens: { du: number; dy: number; r: number };
  frame: FrameSpec; /** the window the face picture covers (head widths) */ window: { u: number; top: number; bottom: number };
};
const make = (a: V3AnimalId): FaceSpec => ({ art: (T as Record<string, { art: FaceSpec['art'] }>)[a].art, lens: (T as Record<string, { lens: FaceSpec['lens'] }>)[a].lens, frame: (FRAME as Record<string, FrameSpec>)[a], window: { u: 0.47, top: -0.4, bottom: 0.27 } });
export const FACE_TABLE = Object.fromEntries(V3_ANIMALS.map((a) => [a, make(a)])) as Record<V3AnimalId, FaceSpec>;
