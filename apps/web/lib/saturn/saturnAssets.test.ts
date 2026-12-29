// The Saturn props (public/saturn): budgets and anchor consistency (SATURN-DESIGN.md "Asset status").
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GLASSES_TUNE } from '../rider/glasses';

const DIR = join(__dirname, '../../public/saturn');
type Gltf = { meshes: { primitives: { indices: number }[] }[]; materials: unknown[]; images: { mimeType?: string }[]; accessors: { count: number }[] };
const glb = (f: string): Gltf => { const b = readFileSync(join(DIR, f)); const len = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + len).toString('utf8')) as Gltf; };
const tris = (g: Gltf) => g.accessors[g.meshes[0].primitives[0].indices].count / 3;

describe('saturn props', () => {
  it('the trike Bati has a glasses fit (same asset as Jupiter / Mercury / Moon)', () => { const t = GLASSES_TUNE.trike; expect(t).toBeDefined(); expect(t.ex).toBeLessThan(0.3); expect(t.er).toBeLessThan(0.2); });
  it.each([['trike-body.glb', 6000], ['my-record-house.glb', 8000], ['fav-cottage.glb', 4000]])('%s: 1 mesh / 1 material / 1 JPEG, tris <= %i', (f, max) => {
    const g = glb(f); expect(g.meshes).toHaveLength(1); expect(g.meshes[0].primitives).toHaveLength(1); expect(g.materials).toHaveLength(1);
    expect(g.images).toHaveLength(1); expect(g.images[0].mimeType).toBe('image/jpeg'); expect(tris(g)).toBeLessThanOrEqual(max);
  });
  it('trike anchors: front +z, wheels touch the ground plane, the seat is above the body bottom, the 3 wheels are 1 front + 2 mirrored rear', () => {
    const a = JSON.parse(readFileSync(join(DIR, 'trike-body.anchors.json'), 'utf8'));
    expect(a.front).toBe('+z'); expect(a.groundY).toBeLessThan(0); expect(a.wheels).toHaveLength(3);
    for (const w of a.wheels) expect(w.pos[1] - w.radius).toBeCloseTo(a.groundY, 2);
    const [f, l, r] = [a.wheels[0], a.wheels[1], a.wheels[2]]; expect(f.pos[0]).toBe(0); expect(l.pos[0]).toBeCloseTo(-r.pos[0], 5); expect(l.pos[2]).toBe(r.pos[2]); expect(f.pos[2]).toBeGreaterThan(0); expect(l.pos[2]).toBeLessThan(0);
    expect(a.seat.pos[1]).toBeGreaterThan(0.3); expect(a.handlebar.pos[2]).toBeGreaterThan(a.seat.pos[2]);
  });
  it('house / cottage anchors have a door on +z', () => { for (const f of ['my-record-house', 'fav-cottage']) { const a = JSON.parse(readFileSync(join(DIR, f + '.anchors.json'), 'utf8')); expect(a.front).toBe('+z'); expect(a.door.pos[2]).toBeGreaterThan(0); } });
});
