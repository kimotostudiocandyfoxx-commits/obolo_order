// Per-animal head fit table for the hair / wig accessories (slot "kazari"). All numbers are in the animal3d model space (1.0 tall, feet on y = 0, +z = front, +x = the model's right = screen right seen from the front),
// measured on the meshes (scripts: vertex slices of public/animal3d/<animal>.glb + the debug ellipsoid overlay of scripts/profileart/ah-harness). Hair is built in head-normalised space and scaled by these.
import { animalNextOn, animalV3On } from '@/lib/avatar/load';
export type AnimalFit = {
  /** head ellipsoid centre and radii (the skull + cheeks, without the ears) */
  c: [number, number, number]; r: [number, number, number];
  /** eye (sunglasses) line height and the half-height of the glasses: nothing may come below `brow` in front */
  eyeY: number; brow: number;
  /** ear roots: azimuth from the front (deg, + = model right), elevation (deg) and the hole radius in head-radius units */
  ears: { az: number; el: number; rad: number }[];
  /** nape level (y) where the robe hood starts; hair that hangs behind the head stops around here */
  nape: number;
  /** round 3: the retargeted hair is lifted by this much (model units) so the bangs clear this animal's sunglasses (dog) */
  hairLift?: number;
};
const FIT_OLD: Record<string, AnimalFit> = {
  cat: { c: [-0.05, 0.775, 0.065], r: [0.185, 0.155, 0.165], eyeY: 0.775, brow: 0.83, ears: [{ az: -42, el: 52, rad: 0.36 }, { az: 42, el: 52, rad: 0.36 }], nape: 0.64 },
  rabbit: { c: [-0.01, 0.735, 0.015], r: [0.17, 0.125, 0.165], eyeY: 0.74, brow: 0.79, ears: [{ az: -28, el: 70, rad: 0.3 }, { az: 28, el: 70, rad: 0.3 }], nape: 0.62 },
  dog: { c: [-0.045, 0.80, 0.02], r: [0.18, 0.175, 0.165], eyeY: 0.83, brow: 0.875, ears: [{ az: -62, el: 40, rad: 0.34 }, { az: 62, el: 40, rad: 0.34 }], nape: 0.64, hairLift: 0.025 },
  hamster: { c: [0, 0.775, 0.02], r: [0.2, 0.15, 0.185], eyeY: 0.77, brow: 0.83, ears: [{ az: -55, el: 50, rad: 0.28 }, { az: 55, el: 50, rad: 0.28 }], nape: 0.63 },
  sheep: { c: [0, 0.82, 0.01], r: [0.17, 0.165, 0.17], eyeY: 0.80, brow: 0.86, ears: [{ az: -80, el: 5, rad: 0.3 }, { az: 80, el: 5, rad: 0.3 }], nape: 0.68 },
  wolf: { c: [0, 0.79, 0.03], r: [0.17, 0.16, 0.15], eyeY: 0.80, brow: 0.855, ears: [{ az: -35, el: 60, rad: 0.3 }, { az: 35, el: 60, rad: 0.3 }], nape: 0.65 },
  deer: { c: [0, 0.775, 0.02], r: [0.175, 0.13, 0.16], eyeY: 0.78, brow: 0.83, ears: [{ az: -60, el: 35, rad: 0.3 }, { az: 60, el: 35, rad: 0.3 }], nape: 0.64 },
  koala: { c: [0, 0.795, 0.02], r: [0.235, 0.14, 0.16], eyeY: 0.78, brow: 0.835, ears: [{ az: -60, el: 45, rad: 0.4 }, { az: 60, el: 45, rad: 0.4 }], nape: 0.66 },
};
/** A-pose heads (public/animal3d-next) are modelled symmetric about x = 0 (measured: vertex slice at the head centre, |x| +-0.176 cat / +-0.175 dog); the old standing cat / dog heads were shifted toward -x, hence c.x = -0.05 / -0.045 there. Other animals: the same table within 0.01. */
const FIT_NEXT: Record<string, AnimalFit> = {
  cat: { ...FIT_OLD.cat, c: [0, 0.775, 0.065] },
  dog: { ...FIT_OLD.dog, c: [0, 0.80, 0.02] },
};
/** v3 heads (public/animal3d-v3, ?animalv3=1): symmetric; eye rows from lib/animal3d/v3/faceTable.json. Within 0.012 of the table above except the wolf, whose head sits 0.035 lower */
const FIT_V3: Record<string, AnimalFit> = { ...FIT_NEXT, wolf: { ...FIT_OLD.wolf, c: [0, 0.755, 0.03], eyeY: 0.765, brow: 0.82, nape: 0.64 } };
/** the fit table; the A-pose heads use FIT_NEXT where it differs (read at access time, the flag is a URL parameter / default constant) */
export const FIT: Record<string, AnimalFit> = new Proxy(FIT_OLD, { get: (t, k: string) => (animalV3On() ? FIT_V3[k] ?? t[k] : animalNextOn() && FIT_NEXT[k] ? FIT_NEXT[k] : t[k]) });
