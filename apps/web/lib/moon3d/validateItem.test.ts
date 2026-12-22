import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHAPES } from '@/components/moon3d/placementItems';
import { DEFAULT_CATALOG } from './placementCatalog';
import { ITEM_LIMITS } from './itemPlacement';
// @ts-expect-error plain .mjs shared with the command line tool
import * as V from '../../../../scripts/moonassets/validate-item.mjs';

type Json = Record<string, unknown>;
/** a tiny GLB writer for the tests: one mesh of triangles from a position array (+ optional extras) */
function glb(pos: Float32Array, opt: { indices?: Uint16Array; json?: (j: Json) => void; image?: Uint8Array; node?: Json } = {}): Uint8Array {
  const parts: Uint8Array[] = [];
  const add = (a: ArrayBufferView) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); const pad = (4 - (u.length % 4)) % 4; const o = new Uint8Array(u.length + pad); o.set(u); parts.push(o); return { off: parts.slice(0, -1).reduce((s, p) => s + p.length, 0), len: u.length }; };
  const p = add(pos);
  const ix = opt.indices ? add(opt.indices) : null;
  const img = opt.image ? add(opt.image) : null;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
  const bufferViews: Json[] = [{ buffer: 0, byteOffset: p.off, byteLength: p.len }];
  const accessors: Json[] = [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max }];
  const prim: Json = { attributes: { POSITION: 0 }, mode: 4 };
  if (ix) { bufferViews.push({ buffer: 0, byteOffset: ix.off, byteLength: ix.len }); accessors.push({ bufferView: 1, componentType: 5123, count: opt.indices!.length, type: 'SCALAR' }); prim.indices = 1; }
  const j: Json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, ...(opt.node ?? {}) }], meshes: [{ primitives: [prim] }], accessors, bufferViews, buffers: [{ byteLength: 0 }] };
  if (img) { bufferViews.push({ buffer: 0, byteOffset: img.off, byteLength: img.len }); j.images = [{ bufferView: bufferViews.length - 1, mimeType: 'image/png' }]; j.textures = [{ source: 0 }]; j.materials = [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }]; (prim as Json).material = 0; }
  opt.json?.(j);
  const bin = new Uint8Array(parts.reduce((s, q) => s + q.length, 0)); let o = 0; for (const q of parts) { bin.set(q, o); o += q.length; }
  (j.buffers as Json[])[0].byteLength = bin.length;
  const js = new TextEncoder().encode(JSON.stringify(j)), jp = new Uint8Array(js.length + ((4 - (js.length % 4)) % 4)).fill(0x20); jp.set(js);
  const out = new Uint8Array(12 + 8 + jp.length + 8 + bin.length), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jp.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(jp, 20);
  dv.setUint32(20 + jp.length, bin.length, true); dv.setUint32(24 + jp.length, 0x004e4942, true); out.set(bin, 28 + jp.length);
  return out;
}
/** a PNG header (signature + IHDR) is all the validator reads */
const png = (w: number, h: number) => { const b = new Uint8Array(33); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]); const dv = new DataView(b.buffer); dv.setUint32(16, w); dv.setUint32(20, h); return b; };
/** a vertical box of the given size standing on y = 0, as triangles (12) */
const box = (w: number, h: number, d: number, repeat = 1): Float32Array => {
  const x = w / 2, z = d / 2, v = [[-x, 0, -z], [x, 0, -z], [x, h, -z], [-x, h, -z], [-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5], [3, 7, 6], [3, 6, 2], [0, 1, 5], [0, 5, 4]];
  const one = f.flatMap((t) => t.flatMap((i) => v[i]));
  return new Float32Array(Array.from({ length: repeat }, () => one).flat());
};
const run = (b: Uint8Array, opt = {}) => V.validateGlbBytes(b, opt) as { pass: boolean; errors: string[]; warnings: string[]; report: { tris: number; bytes: number; textures: string[]; dims: { height: number } } };

describe('validate-item: the limits are the app\'s limits', () => {
  it('match ITEM_LIMITS', () => {
    for (const k of ['maxTris', 'builtinMaxTris', 'maxBytes', 'maxTexture', 'maxTextures', 'maxHeight', 'minHeight', 'maxFootprintR'] as const) expect(V.LIMITS[k], k).toBe(ITEM_LIMITS[k]);
  });
});

describe('validate-item: reading', () => {
  it('reports triangles, bytes and the bounding box of a good model', () => {
    const b = glb(box(0.4, 0.8, 0.4));
    const r = run(b);
    expect(r.pass).toBe(true);
    expect(r.report.tris).toBe(12); expect(r.report.bytes).toBe(b.byteLength);
    expect(r.report.dims.height).toBeCloseTo(0.8, 5);
    expect(r.errors).toEqual([]);
  });
  it('counts indexed geometry and every use of a mesh', () => {
    const idx = new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6]);
    expect(run(glb(box(0.3, 0.5, 0.3), { indices: idx })).report.tris).toBe(3);
    const twice = glb(box(0.3, 0.5, 0.3), { json: (j) => { (j.nodes as Json[]).push({ mesh: 0, translation: [0.2, 0, 0] }); (j.scenes as { nodes: number[] }[])[0].nodes.push(1); } });
    expect(run(twice).report.tris).toBe(24);
  });
  it('applies node scale to the bounds and --unit to the sizes', () => {
    const b = glb(box(0.4, 0.8, 0.4), { node: { scale: [2, 2, 2] } });
    expect(run(b).report.dims.height).toBeCloseTo(1.6, 5);
    expect(run(glb(box(40, 80, 40)), { unit: 100 }).report.dims.height).toBeCloseTo(0.8, 5);
  });
  it('rejects things that are not a GLB with a readable message', () => {
    expect(() => V.parseGlb(new Uint8Array(40))).toThrow(/magic/);
    expect(() => V.parseGlb(new Uint8Array(4))).toThrow();
    const good = glb(box(0.3, 0.3, 0.3));
    expect(() => V.parseGlb(good.subarray(0, 30))).toThrow();
  });
  it('reads PNG, JPEG and WebP sizes', () => {
    expect(V.imageSize(png(256, 128))).toMatchObject({ w: 256, h: 128, type: 'png' });
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 1, 0, 0, 200, 1, 0x11, 0]); // 200 x 256
    expect(V.imageSize(jpg)).toMatchObject({ w: 200, h: 256, type: 'jpeg' });
    expect(V.imageSize(new Uint8Array(40))).toBeNull();
  });
});

describe('validate-item: the rules', () => {
  const fails = (b: Uint8Array, re: RegExp, opt = {}) => { const r = run(b, opt); expect(r.pass).toBe(false); expect(r.errors.join('|')).toMatch(re); };
  it('too many triangles (3000, or 1500 with --builtin)', () => {
    fails(glb(box(0.3, 0.5, 0.3, 251)), /3012 triangles/);
    expect(run(glb(box(0.3, 0.5, 0.3, 250))).pass).toBe(true);
    fails(glb(box(0.3, 0.5, 0.3, 126)), /1512 triangles/, { builtin: true });
  });
  it('too many bytes', () => { fails(glb(box(0.3, 0.5, 0.3, 120), { image: new Uint8Array(ITEM_LIMITS.maxBytes) }), /bytes \(max 204800\)/); });
  it('a texture: one at most, 512 at most, a power of two, readable', () => {
    expect(run(glb(box(0.3, 0.5, 0.3), { image: png(512, 512) })).pass).toBe(true);
    fails(glb(box(0.3, 0.5, 0.3), { image: png(1024, 1024) }), /1024x1024 \(max 512\)/);
    fails(glb(box(0.3, 0.5, 0.3), { image: png(300, 256) }), /not a power of two/);
    fails(glb(box(0.3, 0.5, 0.3), { image: new Uint8Array(40) }), /cannot read its size/);
    fails(glb(box(0.3, 0.5, 0.3), { image: png(64, 64), json: (j) => { (j.images as Json[]).push({ bufferView: 1 }); } }), /2 textures/);
  });
  it('no external files', () => {
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { j.images = [{ uri: 'tex.png' }]; } }), /external files/);
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { (j.buffers as Json[]).push({ uri: 'x.bin', byteLength: 4 }); } }), /external files/);
  });
  it('plain glTF only (no required or unsupported extensions)', () => {
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { j.extensionsRequired = ['KHR_draco_mesh_compression']; j.extensionsUsed = ['KHR_draco_mesh_compression']; } }), /required extensions/);
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { j.extensionsUsed = ['KHR_lights_punctual']; } }), /not allowed: KHR_lights_punctual/);
    expect(run(glb(box(0.3, 0.5, 0.3), { json: (j) => { j.extensionsUsed = ['KHR_materials_unlit']; } })).pass).toBe(true);
  });
  it('one mesh set, one material, no skin / animation / camera / glow / points', () => {
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { (j.meshes as Json[]).push({ primitives: [] }); } }), /2 meshes/);
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { j.materials = [{}, {}]; } }), /2 materials/);
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { j.skins = [{ joints: [0] }]; } }), /skins/);
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { j.animations = [{}]; } }), /animations/);
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { j.cameras = [{}]; } }), /cameras/);
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { j.materials = [{ emissiveFactor: [1, 1, 1] }]; (((j.meshes as Json[])[0].primitives as Json[])[0]).material = 0; } }), /emissive/);
    fails(glb(box(0.3, 0.5, 0.3), { json: (j) => { (((j.meshes as Json[])[0].primitives as Json[])[0]).mode = 1; } }), /only triangle meshes/);
  });
  it('dimension bounds: height 0.15 to 2, footprint inside the ring', () => {
    fails(glb(box(0.3, 0.05, 0.3)), /tall \(min 0.15/);
    fails(glb(box(0.3, 2.5, 0.3)), /tall \(max 2/);
    fails(glb(box(2, 0.5, 2)), /reaches/);
    expect(run(glb(box(0.3, 2, 0.3))).pass).toBe(true);
  });
  it('warns (does not fail) when the base is off the floor or off centre', () => {
    const r = run(glb(box(0.3, 0.5, 0.3), { node: { translation: [0.3, 0.2, 0] } }));
    expect(r.pass).toBe(true); expect(r.warnings.join('|')).toMatch(/not on y = 0/); expect(r.warnings.join('|')).toMatch(/not centred/);
  });
  it('a model with no geometry fails', () => { fails(glb(new Float32Array(0), { json: (j) => { (j.nodes as Json[])[0] = {}; } }), /no triangles/); });
});

describe('validate-item: the default catalog\'s own shapes pass as GLBs (--builtin)', () => {
  for (const c of DEFAULT_CATALOG.filter((x) => x.source === 'builtin')) {
    it(c.id, () => {
      const g = SHAPES[c.shape](), pos = g.attributes.position.array as Float32Array;
      const r = run(glb(new Float32Array(pos)), { builtin: true });
      expect(r.errors).toEqual([]);
      expect(r.report.tris).toBe(c.tris);
    });
  }
});

describe('validate-item: the command line', () => {
  it('exits 0 with PASS, 1 with FAIL, 2 when unreadable', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vitem-')), ok = join(dir, 'ok.glb'), bad = join(dir, 'bad.glb'), junk = join(dir, 'junk.glb');
    writeFileSync(ok, glb(box(0.3, 0.5, 0.3))); writeFileSync(bad, glb(box(0.3, 3, 0.3))); writeFileSync(junk, new Uint8Array(64));
    const script = join(__dirname, '../../../../scripts/moonassets/validate-item.mjs');
    expect(execFileSync('node', [script, ok]).toString()).toMatch(/triangles +12 \/ 3000[\s\S]*PASS/);
    const b = spawnSync('node', [script, bad]); expect(b.status).toBe(1); expect(b.stdout.toString()).toMatch(/FAIL +.*tall/);
    expect(spawnSync('node', [script, junk]).status).toBe(2);
    expect(spawnSync('node', [script]).status).toBe(2);
    expect(JSON.parse(execFileSync('node', [script, ok, '--json']).toString())[0].pass).toBe(true);
  });
});
