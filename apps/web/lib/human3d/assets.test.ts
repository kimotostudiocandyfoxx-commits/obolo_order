import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EARS, HAIR_HEX, SKIN } from './palette';
import { BEARD_IDS, COVER_IDS, HAIR_IDS, headOf } from './parts';
import { HUMAN_REGIONS } from './humanMaterial';

// Human 3D spike asset checks (public/human3d): one model, three opaque RGB mask atlases, region stats, the baked ear set, the head map.
const DIR = resolve(__dirname, '../../public/human3d');
const json = (f: string) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'));
describe('human3d assets', () => {
  it('files, stats, ears, head map', () => {
    for (const f of ['human.glb', 'human.maskA.png', 'human.maskB.png', 'human.maskC.png', 'human.stats.json', 'ears.atlas.png', 'ears.mask.png', 'ears3d.json', 'headmap.json']) expect(existsSync(`${DIR}/${f}`), f).toBe(true);
    expect(statSync(`${DIR}/human.glb`).size).toBeLessThan(900_000);
    // opaque RGB PNGs (colour type 2): iOS Safari decodes alpha PNGs premultiplied
    for (const f of ['human.maskA.png', 'human.maskB.png', 'human.maskC.png', 'ears.atlas.png', 'ears.mask.png']) expect(readFileSync(`${DIR}/${f}`)[25], `${f} colour type`).toBe(2);
    const st = json('human.stats.json').stats as Record<string, { L: number; C: number; h: number; texels: number }>;
    for (const r of ['robe', 'trim', 'boot', 'skin']) expect(st[r], `region ${r}`).toBeTruthy();
    for (const [name, s] of Object.entries(st)) { expect(HUMAN_REGIONS as readonly string[]).toContain(name); expect(s.L).toBeGreaterThan(0); expect(s.L).toBeLessThan(1); expect(s.texels).toBeGreaterThan(50); }
    const ears = json('ears3d.json') as { parts: Record<string, { animal: string; trisPerSide: number }> };
    for (const a of EARS) expect(Object.values(ears.parts).filter((p) => p.animal === a).length, `ear parts of ${a}`).toBeGreaterThanOrEqual(2);
    for (const p of Object.values(ears.parts)) expect(p.trisPerSide * 2).toBeLessThanOrEqual(1500); // per ear part (two sheets)
    const hm = json('headmap.json') as { nu: number; nv: number; r: number[] }; expect(hm.r.length).toBe(hm.nu * hm.nv);
  });
  it('palettes and part ids line up with the 2D catalog', () => {
    expect(SKIN).toHaveLength(12); expect(HAIR_HEX).toHaveLength(14); expect(EARS).toHaveLength(8);
    const cat = JSON.parse(readFileSync(resolve(__dirname, '../../../../design/concepts/moon/human-parts/catalog.json'), 'utf8')).parts as Record<string, unknown>;
    for (const h of HAIR_IDS) expect(cat[`hair-${h}`], `hair-${h}`).toBeTruthy();
    for (const b of BEARD_IDS) expect(cat[`beard-${b}`], `beard-${b}`).toBeTruthy();
    for (const c of COVER_IDS) expect(cat[c], c).toBeTruthy();
    for (const k of ['mochi', 'round', 'wide', 'slim', undefined] as const) { const h = headOf(k); expect(h.r[0]).toBeGreaterThan(0.15); expect(h.c[1]).toBeGreaterThan(0.8); }
    // ONE head: the retired contour ids and an absent contour are the mochi head (round 5)
    for (const k of ['round', 'wide', 'slim', undefined]) expect(headOf(k)).toEqual(headOf('mochi'));
  });
});
