import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GltfTransformDeriver, loadDeriveLibs } from '../src/head3d/derive';

// The real derivation needs @gltf-transform/* + meshoptimizer (not core dependencies yet). The test runs when they can be found: HEAD3D_LIBS_DIR=<folder with node_modules>
// (the lab tools folder) or once they are installed. Input: the committed R tier of a synthetic head (14k tris) used as the master.
const MASTER = resolve(__dirname, '../../../design/style-ac/planetmini/e2e-fig/out/e02/tiers/r.glb');
describe('derive R / M / S from a master (real libraries)', () => {
  it('writes three valid GLBs inside the tier budgets and measures the chin like the web does', async (ctx) => {
    const libs = await loadDeriveLibs();
    if (!libs || !existsSync(MASTER)) return ctx.skip();
    const d = await GltfTransformDeriver.create({}, libs);
    const t = await d.derive(readFileSync(MASTER));
    for (const k of ['r', 'm', 's'] as const) expect(t[k].subarray(0, 4).toString()).toBe('glTF');
    expect(t.tris.m).toBeLessThanOrEqual(3500 * 1.15);
    expect(t.tris.s).toBeLessThanOrEqual(760);
    expect(t.s.length).toBeLessThan(40_000);
    expect(t.m.length).toBeLessThan(250_000);
    expect(t.chin).toBeGreaterThan(0.05);
    expect(t.chin).toBeLessThan(0.2);
  }, 120_000);
});
describe('derive libraries', () => {
  it('a missing library is reported, never a half-working deriver', async () => {
    expect(await loadDeriveLibs('/nonexistent-dir')).toBeNull();
    await expect(GltfTransformDeriver.create({}, null)).rejects.toThrow(/gltf-transform/);
  });
});
