// ANIMAL V3 face table (design/spec/moon-core/ANIMAL-RIG.md "Rebuild v3"): every value comes from the ORIGINAL art of that animal (profile-default/<a>.webp, fox = a3d-refs/fox-front.jpg), in HEAD-WIDTH units:
// origin = face centre on the eye line, u = right (+x seen from the front), dy = DOWN from the eye line.
// faceTable.json = lens / eye row / head width per animal (scripts/profileart/v3/measure-face.mjs + build-face-table.mjs); glasses.json = the shared glasses design; marks (swirl, blush ellipse, moon, petals, spiral, lashes, mouth)
// = public/animal3d-v3/marks/<a>.marks.json (scripts/profileart/v3/extract-marks.mjs). Nothing is copied between animals.
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { StoryCharacterId } from '@/lib/animal3d-rig/story';
/** the nine v3 animals: the 8 choosable ones plus the story fox (fox is NOT in PROFILE_ANIMAL_IDS) */
export type V3AnimalId = ProfileAnimalId | StoryCharacterId;
export const V3_ANIMALS = ['wolf', 'dog', 'cat', 'rabbit', 'hamster', 'koala', 'deer', 'sheep', 'fox'] as const satisfies readonly V3AnimalId[];
import G from './glasses.json';
import T from './faceTable.json';

export type FaceSpec = {
  /** art scale: px per model unit (body 1.0 tall = feet to ear tip), feet row, eye row px, head width px at the eye row, face centre x px */
  art: { pxPerUnit: number; feetY: number; eyeY: number; hw: number; cx: number };
  lens: { du: number; dy: number; r: number; /** half width / half height of the lens (the original lenses are slightly wider than tall) */ rx: number; ry: number; rim: number; wire: number; /** gap in front of the face surface (HW) */ gap: number; /** outward turn of each lens (rad) */ wrap: number };
  bridge: { endDy: number; peakDy: number; thick: number; flare: number };
  temple: { dy: number; len: number; thick: number; stepAt: number; stepThick: number; capW: number; capExtra: number; /** how far the arm runs back along the head (HW) and its radius relative to the stub */ arm: number; armThick: number };
  /** the window the decal mesh covers (HW) */
  window: { u: number; top: number; bottom: number };
  /** true while the body is still the CURRENT mesh with its baked face (a flat fill hides it); false for the v3 bare-face body */ bench?: boolean;
  ink: string; cream: string; fur: string;
  measured: true;
};
const rgb = (a: number[]) => `rgb(${a[0]},${a[1]},${a[2]})`;
export const GLASSES = G;
export const GLASS_COLORS = { top: rgb(G.ring.top), mid: rgb(G.ring.mid), bot: rgb(G.ring.bot), edge: rgb(G.ring.edge), cap: rgb(G.temple.cap.color), lensBase: rgb(G.lens.base), lensEdge: rgb(G.lens.edge), lensCloud: rgb(G.lens.cloud) };
const make = (a: V3AnimalId): FaceSpec => { const t = (T as Record<string, { art: FaceSpec['art']; lens: { du: number; dy: number; r: number; rx: number; ry: number } }>)[a]; return {
  art: { pxPerUnit: t.art.pxPerUnit, feetY: t.art.feetY, eyeY: t.art.eyeY, hw: t.art.hw, cx: t.art.cx },
  lens: { du: t.lens.du, dy: t.lens.dy, r: t.lens.r + G.lens.grow, rx: t.lens.rx + G.lens.grow, ry: t.lens.ry + G.lens.grow, rim: t.lens.r + G.lens.grow + G.rimWidth, wire: G.rimWidth / 2, gap: 0.008, wrap: 0.25 },
  bridge: { ...G.bridge }, temple: { dy: G.temple.dy, len: G.temple.len, thick: G.temple.thick, stepAt: G.temple.stepAt, stepThick: G.temple.stepThick, capW: G.temple.cap.w, capExtra: G.temple.cap.extra, arm: G.temple.arm, armThick: G.temple.armThick },
  window: { u: 0.47, top: -0.4, bottom: 0.27 }, bench: a === 'wolf', ink: '#6e3a2a', cream: '#fbefe0', fur: '#7f9ad0', measured: true }; };
export const FACE_TABLE: Record<V3AnimalId, FaceSpec> = { wolf: make('wolf'), dog: make('dog'), cat: make('cat'), rabbit: make('rabbit'), hamster: make('hamster'), koala: make('koala'), deer: make('deer'), sheep: make('sheep'), fox: make('fox') };
export const V3_PILOT = new Set<string>(['wolf']);
export const animalV3On = (): boolean => typeof location !== 'undefined' && /[?&]animalv3=1(&|$)/.test(location.search);
