// "kazari" (かざり) accessory slot for the 8 animal3d animals: hair / wigs (later hats ...). ONE draw call, <= 2200 tris, one 1024 atlas per hair.
// Every style is made ONCE on the cat (master) and RETARGETED to the other animals by head-ellipsoid normalisation (hullHair.ts hullGeometry(from)); `KAZARI_TUNE` is the per-(animal, style) fit table
// (grow = uniform scale about the head centre, lift = y offset in model units; wool / big ears / antlers). `KAZARI_ALLOWED` = the styles the app offers per animal (antlers / big ears limit some).
// Spec: design/spec/moon-core/ANIMAL-HAIR-3D.md. Avatar data sketch: kazari?: { item: KazariItemId; colour: HairColourId } (null = none).
import * as THREE from 'three';
import { FIT } from './fit';
import { HAIR_COLOURS } from './palette';
import { createHullHair } from './hullHair';

export const KAZARI_MASTER = 'cat';
export const KAZARI_STYLES = [
  { id: 'bob', ja: 'ボブ' }, { id: 'fluffy', ja: 'ふわボブ' }, { id: 'short', ja: 'ショート' }, { id: 'ahoge', ja: 'アホ毛' },
  { id: 'twin', ja: 'ツインテ' }, { id: 'pony', ja: 'ポニテ' }, { id: 'sweep', ja: 'サイドテール' }, { id: 'bun', ja: 'おだんご' },
  { id: 'braids', ja: 'みつあみ' }, { id: 'sidebraid', ja: 'かたおさげ' }, { id: 'wavy', ja: 'ゆるウェーブ' }, { id: 'hime', ja: '姫カット' }, { id: 'afro', ja: 'アフロ' },
] as const;
export type KazariStyleId = (typeof KAZARI_STYLES)[number]['id'];
export type KazariItem = { item: KazariStyleId; colour: string };
export type KazariTune = { grow?: number; lift?: number };
/** styles that have a baked hull asset (public/animal3d-hair/cat-<style>.json); the list the lab shows */
export const KAZARI_BAKED: KazariStyleId[] = ['bob', 'fluffy', 'short', 'ahoge', 'twin', 'pony', 'sweep', 'bun', 'braids', 'sidebraid', 'wavy', 'hime', 'afro'];
/** a hull made on the animal itself (instead of the cat retarget) */
export const KAZARI_OWN_HULLS: string[] = [];   // round 3: the rabbit-own hulls were deleted (the cat retarget is as good, see ANIMAL-HAIR-3D.md Round 3)
/** per-(animal, style) fit; missing = identity */
export const KAZARI_TUNE: Record<string, Partial<Record<KazariStyleId, KazariTune>>> = {};
/** styles offered per animal (default: all baked) */
export const KAZARI_ALLOWED: Record<string, KazariStyleId[] | undefined> = {
  // big ears / antlers / wool: styles whose tails, buns or puffs would collide with them are not offered (see the fit table in ANIMAL-HAIR-3D.md)
  koala: ['bob', 'fluffy', 'short', 'hime'],   // round 3: reduced list (the flat-cap styles were dropped)
  wolf: ['bob', 'fluffy', 'short', 'ahoge', 'twin', 'pony', 'sweep', 'braids', 'sidebraid', 'wavy', 'hime', 'afro'],
  sheep: ['bob', 'fluffy', 'short', 'ahoge', 'pony', 'sweep', 'braids', 'sidebraid', 'wavy', 'hime'],
  deer: ['bob', 'fluffy', 'short', 'ahoge', 'twin', 'pony', 'sweep', 'braids', 'sidebraid', 'wavy', 'hime'],
};
export const allowedStyles = (animal: string): KazariStyleId[] => KAZARI_ALLOWED[animal] ?? KAZARI_BAKED;
export const hullFor = (animal: string, style: string) => (KAZARI_OWN_HULLS.includes(`${animal}-${style}`) ? { id: `${animal}-${style}`, from: animal } : { id: `${KAZARI_MASTER}-${style}`, from: KAZARI_MASTER });

/** the hair mesh of one animal: add it to the animal's root group (model space). base = the animal3d asset base ('/animal3d'); the hair assets live in `${base}-hair` */
export async function createKazari(animal: string, k: KazariItem, base: string, opts?: { dpr?: number }): Promise<THREE.Mesh> {
  const { id, from } = hullFor(animal, k.item); const tune = KAZARI_TUNE[animal]?.[k.item] ?? {};
  const m = await createHullHair(animal, id, k.colour, base, { dpr: opts?.dpr, from });
  const f = FIT[animal]; const g = tune.grow ?? 1;
  if (g !== 1 || tune.lift) { m.scale.setScalar(g); m.position.set(f.c[0] * (1 - g), f.c[1] * (1 - g) + (tune.lift ?? 0), f.c[2] * (1 - g)); }
  m.name = `kazari-${k.item}`; return m;
}
export const setKazariColour = (m: THREE.Mesh, colour: string) => { const t = HAIR_COLOURS[colour]; if (t) (m.material as THREE.ShaderMaterial & { setColour(t: unknown): void }).setColour(t); };

// ---- Round 4: cap + hair SETS (painted caps, 3 kinds). V1 = a cap-only hull worn over an EXISTING hair: 'over' (the hair stays as it is, the cap overlays the crown) or 'under' (the hair shell above the cap edge is cropped away: hair emerges from under the edge).
// V2 = a cap + hair set painted together (the hair is made for the cap, assets cat-set<kind>-cap / cat-set<kind>-hair). Cap colour = any HAIR_COLOURS entry (default sky).
export const CAP_KINDS = [{ id: 'beanie', ja: 'ニット帽' }, { id: 'cap', ja: 'キャップ' }, { id: 'beret', ja: 'ベレー帽' }] as const;
export type CapKind = (typeof CAP_KINDS)[number]['id'];
export type CapMode = 'over' | 'under' | 'set';
export type KazariSet = { item?: KazariStyleId | null; colour: string; cap: { kind: CapKind; mode: CapMode; colour: string } };
/** how far (deg) the cropped hair is kept above the cap edge (hidden under the cap) */
export const CAP_CROP_UP = 3;
export async function createKazariSet(animal: string, k: KazariSet, base: string, opts?: { dpr?: number }): Promise<THREE.Group> {
  const g = new THREE.Group(); g.name = `kazari-set-${k.cap.kind}-${k.cap.mode}`; const from = KAZARI_MASTER;
  const capId = k.cap.mode === 'set' ? `${KAZARI_MASTER}-set${k.cap.kind}-cap` : `${KAZARI_MASTER}-cap${k.cap.kind}`;
  const cap = await createHullHair(animal, capId, k.cap.colour, base, { dpr: opts?.dpr, from }); cap.name = `cap-${k.cap.kind}`; g.add(cap);
  if (k.cap.mode === 'set') { const hair = await createHullHair(animal, `${KAZARI_MASTER}-set${k.cap.kind}-hair`, k.colour, base, { dpr: opts?.dpr, from }); hair.name = 'hair-set'; g.add(hair); }
  else if (k.item) {
    const e = cap.userData.edge as [number, number, number] | null; const crop = k.cap.mode === 'under' && e ? { front: e[0] + CAP_CROP_UP, side: e[1] + CAP_CROP_UP, back: e[2] + CAP_CROP_UP, q: 1.5 } : null;
    const { id, from: f2 } = hullFor(animal, k.item); const hair = await createHullHair(animal, id, k.colour, base, { dpr: opts?.dpr, from: f2, crop }); hair.name = `hair-${k.item}`; g.add(hair);
  }
  return g;
}
export const setKazariSetColours = (g: THREE.Group, hair: string, cap: string) => { for (const o of g.children) { const t = HAIR_COLOURS[o.name.startsWith('cap-') ? cap : hair]; if (t) ((o as THREE.Mesh).material as THREE.ShaderMaterial & { setColour(t: unknown): void }).setColour(t); } };
