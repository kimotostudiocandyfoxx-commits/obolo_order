import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EARS, HAIR_HEX, SKIN } from './palette';
import { BEARD_IDS, COVER_IDS, HAIR_IDS, HAIR_IDS_ALL, buildHairBeardCover, cheekDelta, headOf } from './parts';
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
  it('round 6: typical hair / beards stay within the part budget, the cheek morph is small and leaves the lenses alone', () => {
    const head = headOf('mochi', json('headmap.json')), robe = { L: 0.8, C: 0.12, h: 20 };
    for (const id of HAIR_IDS_ALL) { const r = buildHairBeardCover(head, { hair: { id, c: 1 }, beard: null, cover: null }, robe); expect(r.tris, `hair-${id}`).toBeGreaterThan(300); expect(r.tris, `hair-${id}`).toBeLessThanOrEqual(3000); expect(r.crownQ).toBeGreaterThanOrEqual(1.05); }
    for (const id of BEARD_IDS) { const r = buildHairBeardCover(head, { hair: null, beard: { id, c: 1 }, cover: null }, robe, { L: 0.8, C: 0.065, h: 58 }); expect(r.tris, `beard-${id}`).toBeGreaterThan(100); expect(r.tris, `beard-${id}`).toBeLessThanOrEqual(1600); }
    const d = cheekDelta([0.14, 0.762, 0.1]); expect(Math.abs(d[0])).toBeGreaterThan(0.005); expect(Math.abs(d[0])).toBeLessThan(0.03); // cheeks: out, a few percent of the head width
    const lens = cheekDelta([0.0727, 0.822, 0.15]); expect(Math.hypot(...lens)).toBeLessThan(1e-3); // lens centre: no displacement
    expect(Math.hypot(...cheekDelta([0.14, 0.95, 0.05]))).toBeLessThan(1e-4); // the crown does not move
  });
});
