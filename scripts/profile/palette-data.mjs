// palette + region-stat data readers, no sharp (shared by recolour.mjs, the QA sheets and the unit test)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const REGION_IDS = ['fixed', 'robe', 'trim', 'boot', 'ear', 'forehead', 'cheek', 'blush', 'tail'];
export const readJson = (rel) => JSON.parse(readFileSync(`${ROOT}/${rel}`, 'utf8'));
/** base palette tints of a colour with the per-combo override merged in -> array by region id (0 = null) */
export function mergeTints(base, ov) {
  return REGION_IDS.map((n, i) => (i === 0 ? null : { ...base[n], ...(ov?.[n] ?? {}) }));
}
/** palette tints of an animal x colour: palettes.json + palette-overrides.json ({ "sheep:coral": { robe: { L: .8 } } }) */
export function tintsFor(animal, colour) {
  const pal = readJson('apps/web/lib/profile/palettes.json').colours[colour];
  const ov = existsSync(`${ROOT}/apps/web/lib/profile/palette-overrides.json`) ? readJson('apps/web/lib/profile/palette-overrides.json').overrides ?? {} : {};
  return mergeTints(pal.tints, ov[`${animal}:${colour}`]);
}
/** source mean (L, C, h) of the regions of an animal (regionStats.json) -> array by region id */
export function statsArray(animal) {
  const reg = readJson('apps/web/lib/profile/regionStats.json')[animal].regions;
  return REGION_IDS.map((n) => (reg[n] ? { L: reg[n].L, C: reg[n].C, h: reg[n].h } : null));
}
