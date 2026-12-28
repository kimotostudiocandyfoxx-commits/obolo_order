// Human 3D spike: tiny geometry helpers for the procedural parts (hair / beard / covering shells). Pure three.js, no app state.
import * as THREE from 'three';
export type V3 = [number, number, number];
/** accumulates triangles with per-vertex sRGB colour (raw bytes space, 0..1) */
export class MeshBuf {
  pos: number[] = []; col: number[] = []; aux: number[] = []; idx: number[] = [];
  get tris() { return this.idx.length / 3; }
  /** grid surface: fn(u, v) -> [x, y, z, r, g, b] | null (null = no vertex; cells touching a null are dropped); u, v in 0..1 */
  grid(nu: number, nv: number, fn: (u: number, v: number) => [number, number, number, number, number, number] | [number, number, number, number, number, number, number, number, number] | null, flip = false) {
    const base = this.pos.length / 3, id = new Int32Array((nu + 1) * (nv + 1)).fill(-1);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); if (!p) continue; id[j * (nu + 1) + i] = this.pos.length / 3; this.pos.push(p[0], p[1], p[2]); this.col.push(p[3], p[4], p[5]); this.aux.push(p.length > 6 ? p[6]! : -1, p.length > 6 ? p[7]! : 0, p.length > 6 ? p[8]! : 0); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = id[j * (nu + 1) + i], b = id[j * (nu + 1) + i + 1], c = id[(j + 1) * (nu + 1) + i + 1], d = id[(j + 1) * (nu + 1) + i];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      if (flip) this.idx.push(a, b, d, b, c, d); else this.idx.push(a, d, b, b, d, c);
    }
    return base;
  }
  /** ellipsoid ball (closed), colour fn of the unit normal */
  ball(c: V3, r: V3, col: (n: V3) => [number, number, number], nu = 12, nv = 8) {
    this.grid(nu, nv, (u, v) => { const th = u * Math.PI * 2, ph = (v - 0.5) * Math.PI, n: V3 = [Math.cos(ph) * Math.sin(th), Math.sin(ph), Math.cos(ph) * Math.cos(th)]; const k = col(n); return [c[0] + r[0] * n[0], c[1] + r[1] * n[1], c[2] + r[2] * n[2], k[0], k[1], k[2]]; });
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(this.aux, 3)); g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
}
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
