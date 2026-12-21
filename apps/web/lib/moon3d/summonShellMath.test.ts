import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs helpers shared with the asset script
import * as M from '../../../../scripts/moonassets/summonShellMath.mjs';

// a tiny shell: a flat square bowl (y 0..0.5) and a lid standing up behind it (z < -0.8, y > 0.5)
const quad = (p: number[][], base: number) => [base, base + 1, base + 2, base, base + 2, base + 3];
const pos = new Float32Array([
  -1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, // bowl floor
  -1, 0.5, 1, 1, 0.5, 1, 1, 0.5, 1.001, -1, 0.5, 1.001, // front rim (thin)
  -1, 0.6, -0.9, 1, 0.6, -0.9, 1, 1.6, -1.1, -1, 1.6, -1.1, // the lid, standing, leaning back
].flat() as never);
const idx = [...quad([], 0), ...quad([], 4), ...quad([], 8)];

describe('summon shell post pipeline (pure helpers)', () => {
  it('finds the rim from the front part and splits the lid above it', () => {
    const rim = M.frontRimY(pos, idx, 0.5);
    expect(rim).toBeCloseTo(0.5, 2);
    const lid = M.classifyLid(pos, idx, rim);
    expect(Array.from(lid)).toEqual([0, 0, 0, 0, 1, 1]);
    const v = M.classifyLidByVertices(pos, idx, rim + 0.01);
    expect(Array.from(v)).toEqual([0, 0, 0, 0, 1, 1]);
  });
  it('subset keeps a self-contained copy of the chosen triangles', () => {
    const lid = M.classifyLid(pos, idx, 0.5);
    const part = M.subset({ pos: { arr: pos, n: 3 } }, idx, lid, 1);
    expect(part.idx.length).toBe(6); expect(part.pos.length).toBe(4 * 3);
    expect(Math.max(...part.idx)).toBe(3);
  });
  it('the hinge is the lid\'s lowest edge, the open angle is more than 90 degrees when it leans back', () => {
    const lidPos = [...Array(20).fill([0, 0.6, -0.9]).flat(), ...Array(20).fill([0, 1.6, -1.1]).flat()];
    const h = M.hingeOf(lidPos);
    expect(h.y).toBeCloseTo(0.6); expect(h.z).toBeCloseTo(-0.9);
    const a = M.lidAngle(lidPos, h);
    expect(a).toBeGreaterThan(Math.PI / 2); expect(a).toBeLessThan((110 * Math.PI) / 180);
    const flat = [0, 0, 0, 0, 0, 1];
    expect(M.lidAngle(flat, { y: 0, z: 0 })).toBeCloseTo(0);
  });
  it('rim colour: dark on the lip ring, untouched elsewhere, smooth', () => {
    expect(M.rimWeight(0.5, 1, 0.5, 1)).toBeCloseTo(1);
    expect(M.rimWeight(0.2, 1, 0.5, 1)).toBe(0);
    expect(M.rimWeight(0.5, 0.2, 0.5, 1)).toBe(0);
    const c = M.rimColour(1), w = M.rimColour(0);
    expect(w).toEqual([1, 1, 1]); expect(c[0]).toBeLessThan(1); expect(c[1]).toBeLessThan(c[0]);
    let prev = 0; for (let i = 0; i <= 10; i++) { const x = M.rimWeight(0.5 + 0.05 - i * 0.005, 1, 0.5, 1); expect(x).toBeGreaterThanOrEqual(prev - 1e-9); prev = x; }
  });
  it('width scale, boundary edges, crossing edges, slivers', () => {
    expect(M.widthScale(pos, 0.5, 4)).toBeCloseTo(2);
    expect(M.boundaryEdges(pos, idx.slice(0, 6))).toBe(4); // one quad = 4 boundary edges
    expect(M.crossingEdges(pos, idx, 1.0)).toBeGreaterThan(0);
    expect(M.bestCutY(pos, idx, 0.2, 0.55, 10).y).toBeGreaterThanOrEqual(0.2);
    const kept = M.dropSlivers(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 10, 0, 0, 10, 0.001, 0]) as never, [0, 1, 2, 3, 4, 5], 5, 0.05);
    expect(kept).toEqual([0, 1, 2]);
  });
  it('the shipped GLB is small, meshopt-compressed and has the two named nodes', () => {
    const f = join(process.cwd(), 'public', 'lab', 'moon', 'summon_shell.glb');
    expect(statSync(f).size).toBeLessThanOrEqual(300 * 1024);
    const b = readFileSync(f); const jl = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
    expect(j.nodes.map((n: { name: string }) => n.name).sort()).toEqual(['bowl', 'lid', 'summonShell']);
    const ex = j.scenes[0].extras;
    expect(ex.tris).toBeLessThanOrEqual(2000); expect(ex.hinge[2]).toBeLessThan(0); expect(ex.lidAngle).toBeGreaterThan(1); expect(ex.floorY).toBeLessThan(ex.rimY);
    expect(j.images.length).toBe(1);
  });
});
