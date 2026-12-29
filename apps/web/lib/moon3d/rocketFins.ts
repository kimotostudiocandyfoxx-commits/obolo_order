import * as THREE from 'three';

/**
 * The rocket model's FIN REMNANTS (owner 2026-12-29: during landing / launch one fin stayed behind on the pad). rocket_door.glb was cut into `base` (the pad and its clouds) and `rocket` (hull, fins) by scripts/moonassets/rocket-door-process.mjs; the cut
 * left small pieces of the fins' outer tips (a few triangles each: x +-0.3, y 0.13..0.31 on the 1.0-tall model; four of them, 21 / 19 / 5 / 4 triangles) in `base`. They are separate connected pieces, so when the hull lifts (the launch, the arrival's descent) they
 * stay on the pad with a jagged dark edge. `splitFinRemnants` finds them by connected component (vertices welded) and returns the pad without them plus the pieces, to be parented to the hull. Pure, tested in rocketFins.test.ts.
 */
export type FinSplit = { main: THREE.BufferGeometry; parts: THREE.BufferGeometry | null; components: { tris: number; minY: number; maxY: number }[]; moved: number };
export function splitFinRemnants(geo: THREE.BufferGeometry, o: { maxTris?: number; minY?: number } = {}): FinSplit {
  const maxTris = o.maxTris ?? 100, minY = o.minY ?? 0.1;
  const pos = geo.attributes.position as THREE.BufferAttribute, n = pos.count, T = geo.index ? geo.index.count / 3 : n / 3;
  const vi = (t: number, q: number) => (geo.index ? geo.index.getX(t * 3 + q) : t * 3 + q);
  const par = Array.from({ length: n }, (_, i) => i); const find = (a: number): number => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const key = new Map<string, number>();
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`; const f = key.get(k); if (f !== undefined) par[find(i)] = find(f); else key.set(k, i); }
  for (let t = 0; t < T; t++) { par[find(vi(t, 0))] = find(vi(t, 1)); par[find(vi(t, 1))] = find(vi(t, 2)); }
  const comp = new Map<number, { tris: number[]; minY: number; maxY: number }>();
  for (let t = 0; t < T; t++) { const k = find(vi(t, 0)); const c = comp.get(k) ?? { tris: [], minY: 1e9, maxY: -1e9 }; c.tris.push(t); for (let q = 0; q < 3; q++) { const y = pos.getY(vi(t, q)); c.minY = Math.min(c.minY, y); c.maxY = Math.max(c.maxY, y); } comp.set(k, c); }
  const all = [...comp.values()], largest = all.reduce((a, b) => (b.tris.length > a.tris.length ? b : a), all[0]);
  const keepIdx: number[] = [], moveIdx: number[] = [];
  for (const c of all) { const move = c !== largest && c.tris.length <= maxTris && c.minY >= minY; for (const t of c.tris) for (let q = 0; q < 3; q++) (move ? moveIdx : keepIdx).push(vi(t, q)); }
  const share = (idx: number[]) => { const g = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a); g.setIndex(idx); return g; };
  return { main: share(keepIdx), parts: moveIdx.length ? share(moveIdx) : null, components: all.map((c) => ({ tris: c.tris.length, minY: c.minY, maxY: c.maxY })), moved: moveIdx.length / 3 };
}
