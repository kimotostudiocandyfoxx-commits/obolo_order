// Procedural felt-like hair geometry: thick "pillow" patches on the head ellipsoid (rounded rims), swept tubes (tails, tufts) and balls (buns), merged into ONE BufferGeometry.
// Attributes: position, normal, uv (u around the part, v along it), aEdge (0 at a free rim .. 1 inside; the contact shadow / rim darkening), aTie (1 = the small accent tie / ball).
import * as THREE from 'three';
import type { AnimalFit } from './fit';

export type V3 = [number, number, number];
export type Part = { pos: number[]; uv: number[]; edge: number[]; tie: number[]; idx: number[]; poles: { row: number[]; ring: number[] }[] };
export const D2R = Math.PI / 180;
export const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const r0Of = (f: AnimalFit) => (f.r[0] + f.r[1] + f.r[2]) / 3;
/** point on the head ellipsoid scaled by k (az from the front, + = model right; el above the horizon) */
export const headPoint = (f: AnimalFit, az: number, el: number, k = 1): V3 => [f.c[0] + k * f.r[0] * Math.cos(el) * Math.sin(az), f.c[1] + k * f.r[1] * Math.sin(el), f.c[2] + k * f.r[2] * Math.cos(el) * Math.cos(az)];
export const headDir = (az: number, el: number): V3 => [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
/** round "pillow" profile: 0 at the rim, steep start, 1 inside (a circular edge: the rim reads as a rolled felt edge) */
export const pillow = (s: number) => { const t = clamp(s); return Math.sqrt(1 - (1 - t) * (1 - t)); };

export const emptyPart = (): Part => ({ pos: [], uv: [], edge: [], tie: [], idx: [], poles: [] });
/** a (nu x nv) parametric grid; wrapU closes u (azimuth). f(u,v) -> position + edge value + optional tie flag. poleRows: rows whose vertices coincide (normals fixed after) */
export function gridPart(nu: number, nv: number, wrapU: boolean, f: (u: number, v: number) => { p: V3; e: number; tie?: number }, poleRows: number[] = [], flip = false): Part {
  const P = emptyPart(); const cols = nu;
  for (let j = 0; j < nv; j++) for (let i = 0; i < cols; i++) { const u = wrapU ? i / nu : i / (nu - 1), v = j / (nv - 1); const r = f(u, v); P.pos.push(...r.p); P.uv.push(u, v); P.edge.push(r.e); P.tie.push(r.tie ?? 0); }
  const nI = wrapU ? nu : nu - 1;
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nI; i++) { const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = (j + 1) * cols + i, d = (j + 1) * cols + ((i + 1) % cols); if (flip) P.idx.push(a, b, d, a, d, c); else P.idx.push(a, d, b, a, c, d); }
  P.poles = poleRows.map((j) => ({ row: Array.from({ length: cols }, (_, i) => j * cols + i), ring: Array.from({ length: cols }, (_, i) => (j === 0 ? 1 : nv - 2) * cols + i) }));
  return P;
}
/** sweep a circle along a path: radius(t), t in 0..1; the ends are rounded (radius goes to 0 as a quarter circle) */
export function tubePart(path: V3[], radius: (t: number) => number, o: { seg?: number; rings?: number; tie?: (t: number) => number; roundStart?: boolean; edgeFn?: (t: number) => number } = {}): Part {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal'); const rings = o.rings ?? 28, seg = o.seg ?? 14;
  const frames = curve.computeFrenetFrames(rings, false);
  return gridPart(seg, rings + 1, true, (u, v) => {
    const t = v, p = curve.getPointAt(t), idx = Math.min(rings, Math.round(t * rings)); const N = frames.normals[idx], B = frames.binormals[idx];
    let r = radius(t); const endR = 0.14; if (t > 1 - endR) r *= Math.sqrt(Math.max(0, 1 - ((t - (1 - endR)) / endR) ** 2)); if (o.roundStart && t < endR) r *= Math.sqrt(Math.max(0, 1 - ((endR - t) / endR) ** 2));
    const a = u * Math.PI * 2; const dx = Math.cos(a) * r, dy = Math.sin(a) * r;
    return { p: [p.x + N.x * dx + B.x * dy, p.y + N.y * dx + B.y * dy, p.z + N.z * dx + B.z * dy], e: o.edgeFn ? o.edgeFn(t) : clamp(Math.min(t, 1 - t) * 6, 0.25, 1) + 0, tie: o.tie ? o.tie(t) : 0 };
  }, [0, rings]);
}
export function ballPart(c: V3, r: [number, number, number], o: { tie?: number } = {}): Part {
  return gridPart(18, 12, true, (u, v) => { const a = u * Math.PI * 2, e = (v - 0.5) * Math.PI; return { p: [c[0] + r[0] * Math.cos(e) * Math.cos(a), c[1] + r[1] * Math.sin(e), c[2] + r[2] * Math.cos(e) * Math.sin(a)], e: 0.8, tie: o.tie ?? 0 }; }, [0, 11]);
}
export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], edge: number[] = [], tie: number[] = [], idx: number[] = []; const poles: { row: number[]; ring: number[] }[] = []; let off = 0;
  for (const p of parts) { pos.push(...p.pos); uv.push(...p.uv); edge.push(...p.edge); tie.push(...p.tie); for (const i of p.idx) idx.push(i + off); for (const r of p.poles) poles.push({ row: r.row.map((i) => i + off), ring: r.ring.map((i) => i + off) }); off += p.pos.length / 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1)); g.setAttribute('aTie', new THREE.Float32BufferAttribute(tie, 1)); g.setIndex(idx); g.computeVertexNormals();
  // pole rows (coinciding vertices of a ball / tube end): their normal = the mean normal of the ring next to them (the faces there are degenerate)
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (const { row, ring } of poles) { const s = new THREE.Vector3(); for (const i of ring) s.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i))); s.normalize(); for (const i of row) n.setXYZ(i, s.x, s.y, s.z); }
  n.needsUpdate = true; g.computeBoundingSphere(); return g;
}
