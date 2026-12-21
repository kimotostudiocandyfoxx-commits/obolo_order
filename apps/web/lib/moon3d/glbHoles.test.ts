import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** open boundary edges of an uncompressed GLB's first mesh (positions welded to 1/5000): an edge used by exactly one triangle is a hole's rim */
function boundaryEdges(file: string): { tris: number; boundary: number } {
  const buf = readFileSync(join(process.cwd(), 'public', 'lab', 'moon', file));
  const jl = buf.readUInt32LE(12);
  const j = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8')) as { meshes: { primitives: { attributes: { POSITION: number }; indices: number }[] }[]; accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number }[]; bufferViews: { byteOffset?: number; byteStride?: number }[]; extensionsUsed?: string[] };
  expect(j.extensionsUsed ?? []).not.toContain('EXT_meshopt_compression'); // this reader needs plain buffers
  const bin = 20 + jl + 8;
  const prim = j.meshes[0].primitives[0];
  const acc = (i: number) => j.accessors[i];
  const off = (a: { bufferView: number; byteOffset?: number }) => bin + (j.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
  const pa = acc(prim.attributes.POSITION), ia = acc(prim.indices);
  const stride = j.bufferViews[pa.bufferView].byteStride ?? 12, pos = new Float32Array(pa.count * 3);
  for (let i = 0; i < pa.count; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = buf.readFloatLE(off(pa) + i * stride + k * 4);
  const idx: number[] = [];
  for (let i = 0; i < ia.count; i++) idx.push(ia.componentType === 5123 ? buf.readUInt16LE(off(ia) + i * 2) : buf.readUInt32LE(off(ia) + i * 4));
  const ids = new Map<string, number>(), vid = (i: number) => { const k = `${Math.round(pos[i * 3] * 5000)},${Math.round(pos[i * 3 + 1] * 5000)},${Math.round(pos[i * 3 + 2] * 5000)}`; if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k)!; };
  const ec = new Map<string, number>();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const x = vid(idx[t + k]), y = vid(idx[t + (k + 1) % 3]); if (x === y) continue; const e = x < y ? `${x}_${y}` : `${y}_${x}`; ec.set(e, (ec.get(e) ?? 0) + 1); }
  return { tris: idx.length / 3, boundary: [...ec.values()].filter((c) => c === 1).length };
}

describe('Moon GLBs have no open holes', () => {
  it('cloudring.glb (the cloud the sofa sits on) is closed: the oval gap on its front edge is capped (scripts/moonassets/cloudring-fixholes.mjs)', () => {
    const r = boundaryEdges('cloudring.glb');
    expect(r.boundary).toBe(0);
    expect(r.tris).toBeLessThanOrEqual(3100);
  });
});
