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
export const KAZARI_OWN_HULLS: string[] = ['rabbit-bob', 'rabbit-twin', 'rabbit-pony'];
/** per-(animal, style) fit; missing = identity */
export const KAZARI_TUNE: Record<string, Partial<Record<KazariStyleId, KazariTune>>> = {};
/** styles offered per animal (default: all baked) */
export const KAZARI_ALLOWED: Record<string, KazariStyleId[] | undefined> = {
  // big ears / antlers / wool: styles whose tails, buns or puffs would collide with them are not offered (see the fit table in ANIMAL-HAIR-3D.md)
  koala: ['bob', 'fluffy', 'short', 'ahoge', 'wavy', 'hime', 'braids', 'sidebraid'],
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
