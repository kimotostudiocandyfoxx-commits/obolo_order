// Human 3D spike (PROFILE-HUMAN-3D.md section 5): the 8 animals' ears as INFLATED PAINTED SPRITES. The 20 ear parts of the 2D parts maker (design/concepts/moon/human-parts/ears) are baked offline
// (scripts/profileart/h3d-ears.py) into one atlas + coverage / inner-region mask + a coarse grid mesh per part with a puff thickness. At run time a part is placed with the 2D compositor's rule
// (root uv on the head ellipse, rootPx, fit table, pushed out by the hair / cover shell factor q), draped on the head ellipsoid, and inflated (front and back sheet meeting at the painted silhouette).
import * as THREE from 'three';
import type { Head } from './parts';
import type { Lch } from './palette';
import type { EarId } from './palette';

export type EarPart = { animal: string; k: number; side: 'L' | 'R'; mode: string; uv: [number, number]; rootPx: [number, number]; adj: [number, number]; size: [number, number]; axis: number; fit: { rot: number; scale: number; dx: number; dy: number; sink: number }; verts: number[][]; idx: number[]; trisPerSide: number };
export type EarsData = { atlas: [number, number]; scale: number; stats: Record<string, Lch>; parts: Record<string, EarPart> };
const PX = 1 / 1270.5; // art px -> model units (the human base: 1270 px per unit across, 1294 along y; the head is round so one number)
const HEAD_PX = { rx: 202, ry: 201 }; // unwarped base head ellipse in the 1024x1536 art
/** build the ear geometry of one animal for this head. crownQ = shell radius factor of hair / cover (the ear root is pushed out by it, like the 2D rule q). thick = puff in units. */
export function buildEars(data: EarsData, animal: EarId, h: Head, crownQ: number, o: { thick?: number; lean?: number } = {}): { geom: THREE.BufferGeometry; tris: number } | null {
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [], nrm: number[] = [];
  for (const [file, p] of Object.entries(data.parts)) {
    if (p.animal !== animal) continue;
    const sc = p.fit.scale, th = (p.fit.rot * (p.side === 'L' ? -1 : 1) * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th);
    // root target on the head ellipse (uv relative to the ellipse), pushed out by q along the ray, then the fit table's dx (outwards) / dy (down) / sink (into the head)
    const ux = p.uv[0], uy = p.uv[1], len = Math.hypot(ux, uy), q = Math.max(1, crownQ * 0.98);
    const sg = p.side === 'L' ? -1 : 1;
    const sinkU = ((p.adj?.[2] ?? 0) + p.fit.sink) * PX / (h.r[0] * (len || 1));
    const rootX = h.c[0] + h.r[0] * ux * (q - sinkU), rootY = h.c[1] - h.r[1] * uy * (q - sinkU);
    const tx = rootX + (((p.adj?.[0] ?? 0) + p.fit.dx) * sg) * PX, ty = rootY - ((p.adj?.[1] ?? 0) + p.fit.dy) * PX;
    const base = pos.length / 3, thick = o.thick ?? 0.028, lean = o.lean ?? 0.1;
    const place = (v: number[]) => {
      const dx = (v[0] - p.rootPx[0]) * sc, dy = (v[1] - p.rootPx[1]) * sc, rx = dx * cs - dy * sn, ry = dx * sn + dy * cs;
      const x = tx + rx * PX, y = ty - ry * PX, r = Math.hypot((x - h.c[0]) / h.r[0], (y - h.c[1]) / h.r[1]);
      const zs = r < 1 ? h.r[2] * Math.sqrt(1 - r * r) : 0;
      // drape: inside the head outline the sheet sits just under the skin (hidden, the ear grows out of the head), outside it curves back
      const z = r < 1 ? zs - 0.02 : -lean * (r - 1) * h.r[2];
      return [x, y, z];
    };
    for (const v of p.verts) { const [x, y, z] = place(v), t = v[2] * thick * (1 + 0.6 * (p.size[0] > 250 ? 1 : 0)); pos.push(x, y, z + t); uvs.push(v[3], v[4]); nrm.push(0, 0, 1); }
    for (let i = 0; i < p.idx.length; i += 3) idx.push(base + p.idx[i], base + p.idx[i + 1], base + p.idx[i + 2]);
    const base2 = pos.length / 3;
    for (const v of p.verts) { const [x, y, z] = place(v), t = v[2] * thick * (1 + 0.6 * (p.size[0] > 250 ? 1 : 0)); pos.push(x, y, z - t); uvs.push(v[3], v[4]); nrm.push(0, 0, -1); }
    for (let i = 0; i < p.idx.length; i += 3) idx.push(base2 + p.idx[i], base2 + p.idx[i + 2], base2 + p.idx[i + 1]);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  return { geom: g, tris: idx.length / 3 };
}
