// Head surface queries on the rest-pose mesh (root space): front(x, y) = the foremost surface point of a ray along -z, side(sign, y, z) = the outermost |x|. Triangles are binned, so a whole face grid costs a few ms.
import * as THREE from 'three';
const N = 64;
export class HeadSurface {
  private t: Float32Array; private xy: number[][] = Array.from({ length: N * N }, () => []); private zy: number[][] = Array.from({ length: N * N }, () => []); private x0: number; private y0: number; private sx: number; private sy: number; private z0 = -0.45; private sz = N / 0.9;
  constructor(mesh: THREE.Mesh, root: THREE.Object3D, box: { x: number; y0: number; y1: number }) {
    root.updateMatrixWorld(true); const m = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld); const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index; const n = idx ? idx.count : pos.count; const out: number[] = []; const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < n; i += 3) { let keep = false; for (let k = 0; k < 3; k++) { v[k].fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(m); if (Math.abs(v[k].x) < box.x && v[k].y > box.y0 && v[k].y < box.y1) keep = true; } if (keep) for (let k = 0; k < 3; k++) out.push(v[k].x, v[k].y, v[k].z); }
    this.t = new Float32Array(out); this.x0 = -box.x; this.sx = N / (2 * box.x); this.y0 = box.y0; this.sy = N / (box.y1 - box.y0); const c = (q: number) => Math.max(0, Math.min(N - 1, Math.floor(q))); const t = this.t;
    for (let i = 0; i < t.length; i += 9) { const mm = (o: number) => [Math.min(t[i + o], t[i + 3 + o], t[i + 6 + o]), Math.max(t[i + o], t[i + 3 + o], t[i + 6 + o])]; const X = mm(0), Y = mm(1), Z = mm(2); const ya = c((Y[0] - this.y0) * this.sy), yb = c((Y[1] - this.y0) * this.sy);
      for (let y = ya; y <= yb; y++) { for (let x = c((X[0] - this.x0) * this.sx); x <= c((X[1] - this.x0) * this.sx); x++) this.xy[y * N + x].push(i); for (let z = c((Z[0] - this.z0) * this.sz); z <= c((Z[1] - this.z0) * this.sz); z++) this.zy[y * N + z].push(i); } }
  }
  private cell(list: number[][], a: number, b: number) { const x = Math.floor(a), y = Math.floor(b); return x < 0 || y < 0 || x >= N || y >= N ? [] : list[y * N + x]; }
  /** z of the foremost hit, null = no surface */
  front(x: number, y: number): number | null {
    const t = this.t; let best: number | null = null;
    for (const i of this.cell(this.xy, (x - this.x0) * this.sx, (y - this.y0) * this.sy)) {
      const ax = t[i], ay = t[i + 1], bx = t[i + 3], by = t[i + 4], cx = t[i + 6], cy = t[i + 7]; const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-12) continue;
      const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, l3 = 1 - l1 - l2; if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue; const z = l1 * t[i + 2] + l2 * t[i + 5] + l3 * t[i + 8]; if (best === null || z > best) best = z;
    }
    return best;
  }
  side(sign: number, y: number, z: number): number | null {
    const t = this.t; let best: number | null = null;
    for (const i of this.cell(this.zy, (z - this.z0) * this.sz, (y - this.y0) * this.sy)) {
      const ay = t[i + 1], az = t[i + 2], by = t[i + 4], bz = t[i + 5], cy = t[i + 7], cz = t[i + 8]; const d = (bz - cz) * (ay - cy) + (cy - by) * (az - cz); if (Math.abs(d) < 1e-12) continue;
      const l1 = ((bz - cz) * (y - cy) + (cy - by) * (z - cz)) / d, l2 = ((cz - az) * (y - cy) + (ay - cy) * (z - cz)) / d, l3 = 1 - l1 - l2; if (l1 < 0 || l2 < 0 || l3 < 0) continue; const x = l1 * t[i] + l2 * t[i + 3] + l3 * t[i + 6]; if (x * sign <= 0) continue; if (best === null || x * sign > best * sign) best = x;
    }
    return best;
  }
}
