// Shared geometry helpers of the course scenes: a strip along a course (ribbon), vertex colouring, non-indexed with uv. Pure three.js, no scene state.
import * as THREE from 'three';
import { posAt } from '@/lib/saturnplay/course/frame';
import type { Course } from '@/lib/saturnplay/course/generate';

export const ROAD_Y = 0.3;
export const colorGeo = (g: THREE.BufferGeometry, hex: THREE.ColorRepresentation) => { const k = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const plain = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };
/** a strip along the course: for every sample (closed ring unless `ends`), the profile points (d right-positive, y above the road top) become vertices; consecutive samples and profile points make quads */
export type Prof = { d: number; y: number; hex?: string }[];
export function ribbon(c: Course, prof: Prof, o: { uv?: boolean; tile?: number; yOff?: number; flip?: boolean; /** leave out the segments for which this is true (the rim opening) */ skip?: (seg: number) => boolean } = {}): THREE.BufferGeometry {
  const n = c.n, P = prof.length, rows = o.uv ? n + 1 : n, pos = new Float32Array(rows * P * 3), col = new Float32Array(rows * P * 3), uv = new Float32Array(rows * P * 2), idx: number[] = [];
  const cc = prof.map((p) => new THREE.Color(p.hex ?? '#ffffff'));
  for (let i = 0; i < rows; i++) {
    const ii = i % n, s = ii * c.ds, p = posAt(c, s, 0), nx = -Math.cos(p.h), nz = Math.sin(p.h);
    for (let j = 0; j < P; j++) { const k = (i * P + j) * 3; pos[k] = p.x + nx * prof[j].d; pos[k + 1] = p.y + (o.yOff ?? ROAD_Y) + prof[j].y; pos[k + 2] = p.z + nz * prof[j].d; col[k] = cc[j].r; col[k + 1] = cc[j].g; col[k + 2] = cc[j].b; const u = (i * P + j) * 2; uv[u] = (prof[j].d + 3.9) / 7.8; uv[u + 1] = (i * c.ds) / (o.tile ?? 12); }
  }
  const segs = o.uv ? n : n; for (let i = 0; i < segs; i++) { if (o.skip?.(i)) continue; const a = i, b = o.uv ? i + 1 : (i + 1) % n; for (let j = 0; j < P - 1; j++) { const q0 = a * P + j, q1 = a * P + j + 1, q2 = b * P + j + 1, q3 = b * P + j; if (o.flip) idx.push(q0, q2, q1, q0, q3, q2); else idx.push(q0, q1, q2, q0, q2, q3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

