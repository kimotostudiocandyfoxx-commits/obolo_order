import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REGION_NAMES } from '../animalMaterial';
import { ANIMAL3D_V3 } from '@/lib/avatar/load';
import { FACE_TABLE, V3_ANIMALS } from './animalFace';

// REBUILD v3 assets (public/animal3d-v3, flag ?animalv3=1): nine bare-face bodies + the glasses atlas + the face marks; no baked look layers
const DIR = resolve(__dirname, '../../../public/animal3d-v3'); const json = (f: string) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'));
describe('animal3d-v3 assets', () => {
  it('the loader, the face table and the files know the same nine animals', () => { expect([...ANIMAL3D_V3].sort()).toEqual([...V3_ANIMALS].sort()); expect(ANIMAL3D_V3.size).toBe(9); expect(ANIMAL3D_V3.has('sheep') && ANIMAL3D_V3.has('fox')).toBe(true); });
  for (const a of V3_ANIMALS) it(`${a}: body, masks, stats, glasses, marks`, () => {
    expect(statSync(`${DIR}/${a}.glb`).size).toBeLessThan(900_000);
    const b = readFileSync(`${DIR}/${a}.glb`); const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { skins: { joints: unknown[] }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]; materials: unknown[]; accessors: { count: number }[] };
    expect(j.skins.length).toBe(1); expect(j.skins[0].joints.length).toBe(27); expect(j.meshes.length).toBe(1); expect(j.meshes[0].primitives.length).toBe(1); expect(j.materials.length).toBe(1); expect(j.meshes[0].primitives[0].attributes.WEIGHTS_0).toBeDefined(); expect(j.accessors[j.meshes[0].primitives[0].indices].count / 3).toBeLessThan(15_000);
    for (const m of ['maskA', 'maskB', 'maskC']) expect(readFileSync(`${DIR}/${a}.${m}.png`)[25], `${m} colour type`).toBe(2); // opaque RGB (iOS decodes alpha PNGs premultiplied)
    const st = json(`${a}.stats.json`) as { v3: number; stats: Record<string, { L: number; C: number; texels: number }>; grade?: { L: number; C: number } };
    expect(st.v3).toBe(1); for (const r of ['robe', 'trim', 'boot', 'ear']) expect(st.stats[r], r).toBeTruthy(); expect(st.stats.robe.C).toBe(0); // neutral cloth: the tint brings the whole colour
    for (const [n, s] of Object.entries(st.stats)) { expect(REGION_NAMES as readonly string[]).toContain(n); expect(s.L).toBeGreaterThan(0.3); expect(s.L).toBeLessThan(1); expect(s.texels).toBeGreaterThan(20); }
    expect(existsSync(`${DIR}/glasses/${a}.jpg`)).toBe(true); const mk = (json(`marks/${a}.marks.json`) as { marks: { name: string; file?: string }[] }).marks; expect(mk.some((m) => m.name === 'mouth')).toBe(true); for (const m of mk) if (m.file) expect(existsSync(`${DIR}/marks/${m.file}`), m.file).toBe(true);
    const f = FACE_TABLE[a]; expect(f.art.hw).toBeGreaterThan(400); expect(f.art.eyeY).toBeLessThan(f.art.feetY - f.art.pxPerUnit * 0.6); expect(f.frame).toBeTruthy();
  });
});

describe('v3 flag', () => {
  const at = async (search: string) => { (globalThis as { location?: unknown }).location = { search }; const { animalV3On } = await import('@/lib/avatar/v3flag'); const { snapKey } = await import('@/lib/chat3d/snapshotCache'); const r = [animalV3On(), snapKey({ kind: 'wolf', color: 'ruri', expr: 'none', preset: 'full', px: 96 })] as const; delete (globalThis as { location?: unknown }).location; return r; };
  it('is off unless asked for, and a stored thumbnail of one body never stands in for the other', async () => { const off = await at(''), on = await at('?x=1&animalv3=1'), zero = await at('?animalv3=0'); expect(off[0]).toBe(false); expect(on[0]).toBe(true); expect(zero[0]).toBe(false); expect(on[1]).not.toBe(off[1]); });
});
