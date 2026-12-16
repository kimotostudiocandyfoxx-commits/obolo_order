import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addSmoothNormals } from './paint';

/**
 * The balloon-house shop family (client 2026-12-16: Uranus's shops are round, balloon-like buildings, because balloons fly everywhere
 * there; My Shop is the biggest and most elaborate). Built from procedural geometry (a lathe body in the shape of a gourd, a plump
 * sphere or a teardrop; a round door with a step and a scalloped awning; round windows with flower boxes; a basket-like balcony ring;
 * rope ties to stakes; a pennant) and painted with flat per-face colours (stripes, diagonals, checks, waves, with a hand-painted
 * jitter), so one house is 3-6k triangles and one InstancedMesh. Units: the house is 1 tall, its front is +z, its feet at y = 0.
 */
export type HouseSpec = {
  name: string;
  /** (height fraction t, radius) control points of the body, from the foot (t = 0) to the closed top (t = 1) */
  profile: [number, number][];
  /** colours of the skin, how many painted panels round the body, and the pattern */
  skin: string[];
  panels: number;
  pattern: 'stripe' | 'diag' | 'check' | 'wave';
  /** gold/ivory trim bands at these heights */
  trim: { colour: string; at: number[] };
  awning: [string, string];
  door: { w: number; h: number; wood: string; light: string };
  windows: number;
  balcony: { y: number; wide: boolean } | null;
  ties: number;
  flag: string;
  /** a bigger, richer house: a second awning, bunting ring, more flower boxes */
  hero?: boolean;
  /** gold rope net: meridians (count) and rings at these heights */
  net?: { meridians: number; rings: number[] };
  /** cream polka dots on the body */
  dots?: boolean;
  /** hanging ribbons from the top (colours) */
  ribbons?: string[];
  /** a hanging round sign at the front-left */
  sign?: boolean;
};

export const col = (hex: string) => new THREE.Color(hex);
/** a painter's jitter on a flat colour (value only, hashed on the position so it is stable) */
export function jit(c: THREE.Color, k: number, amt = 0.05): THREE.Color {
  const h = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  const f = 1 + ((h - Math.floor(h)) - 0.5) * amt * 2;
  return c.clone().multiplyScalar(f);
}

/** a smooth radius for a control polygon (Catmull-Rom on r(t)) */
function radiusAt(pts: [number, number][], t: number): number {
  const n = pts.length - 1;
  let i = 0;
  while (i < n - 1 && pts[i + 1][0] < t) i++;
  const [t0, r0] = pts[i];
  const [t1, r1] = pts[i + 1];
  const pm = pts[Math.max(0, i - 1)][1];
  const pn = pts[Math.min(n, i + 2)][1];
  const u = t1 === t0 ? 0 : Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (2 * r0 + (-pm + r1) * u + (2 * pm - 5 * r0 + 4 * r1 - pn) * u2 + (-pm + 3 * r0 - 3 * r1 + pn) * u3);
}

export type Mesh = { pos: number[]; col: number[]; uv: number[]; bodyUv: ((p: number[]) => number[]) | null };
export const newMesh = (): Mesh => ({ pos: [], col: [], uv: [], bodyUv: null });
export function tri(m: Mesh, a: number[], b: number[], c: number[], colour: THREE.Color) {
  m.pos.push(...a, ...b, ...c);
  for (const p of [a, b, c]) m.uv.push(...(m.bodyUv ? m.bodyUv(p) : [0.03, 0.97]));
  for (let i = 0; i < 3; i++) m.col.push(colour.r, colour.g, colour.b);
}
export function quad(m: Mesh, a: number[], b: number[], c: number[], d: number[], colour: THREE.Color) {
  tri(m, a, b, c, colour);
  tri(m, a, c, d, colour);
}
/** a vertical-axis cylinder / truncated cone ring segment from angle a0 to a1 */
export function ring(m: Mesh, cx: number, cy: number, cz: number, r0: number, r1: number, h: number, a0: number, a1: number, seg: number, colour: THREE.Color, cap = false) {
  for (let i = 0; i < seg; i++) {
    const s0 = a0 + ((a1 - a0) * i) / seg;
    const s1 = a0 + ((a1 - a0) * (i + 1)) / seg;
    const p = (r: number, s: number, y: number) => [cx + Math.sin(s) * r, cy + y, cz + Math.cos(s) * r];
    quad(m, p(r0, s0, 0), p(r0, s1, 0), p(r1, s1, h), p(r1, s0, h), jit(colour, i * 3.1 + cy * 9));
    if (cap) tri(m, p(r1, s0, h), p(r1, s1, h), [cx, cy + h, cz], colour);
  }
}
export const sphere = (m: Mesh, cx: number, cy: number, cz: number, r: number, colour: THREE.Color, sx = 1, sy = 1, sz = 1, seg = 8) => {
  for (let j = 0; j < seg; j++) {
    const v0 = (j / seg) * Math.PI;
    const v1 = ((j + 1) / seg) * Math.PI;
    for (let i = 0; i < seg * 2; i++) {
      const u0 = (i / (seg * 2)) * Math.PI * 2;
      const u1 = ((i + 1) / (seg * 2)) * Math.PI * 2;
      const P = (u: number, v: number) => [cx + Math.sin(v) * Math.sin(u) * r * sx, cy + Math.cos(v) * r * sy, cz + Math.sin(v) * Math.cos(u) * r * sz];
      quad(m, P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), colour);
    }
  }
};
/** a thin rod from a to b (6 sides) */
export function rod(m: Mesh, a: number[], b: number[], w: number, colour: THREE.Color) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0, 1));
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize().multiplyScalar(w);
  const up = new THREE.Vector3().crossVectors(d, side).normalize().multiplyScalar(w);
  const corners = [side.clone(), up.clone(), side.clone().negate(), up.clone().negate()];
  for (let i = 0; i < 4; i++) {
    const c0 = corners[i];
    const c1 = corners[(i + 1) % 4];
    quad(m, [a[0] + c0.x, a[1] + c0.y, a[2] + c0.z], [a[0] + c1.x, a[1] + c1.y, a[2] + c1.z], [b[0] + c1.x, b[1] + c1.y, b[2] + c1.z], [b[0] + c0.x, b[1] + c0.y, b[2] + c0.z], colour);
  }
}

export function buildHouse(spec: HouseSpec): THREE.BufferGeometry {
  const m = newMesh();
  const P = spec.profile;
  const skin = spec.skin.map(col);
  const rows = 34;
  const seg = spec.panels;
  const trimC = col(spec.trim.colour);
  // --- the body: a lathe; each face is one flat painted colour (a stripe, a diagonal, a check, a wave), gold trim at fixed heights
  const ts: number[] = [];
  for (let i = 0; i <= rows; i++) ts.push(Math.sin((i / rows) * Math.PI * 0.5 + 0) * 0.0 + i / rows);
  const sub = 2; // sub-faces per panel round the body (rounder look)
  m.bodyUv = (p) => [(Math.atan2(p[0], p[2]) / (Math.PI * 2)) * 3 + 0.5, p[1] * 3.2];
  for (let i = 0; i < rows; i++) {
    const t0 = ts[i];
    const t1 = ts[i + 1];
    const r0 = radiusAt(P, t0);
    const r1 = radiusAt(P, t1);
    const onTrim = spec.trim.at.some((a) => Math.abs((t0 + t1) / 2 - a) < 0.012);
    for (let j = 0; j < seg * sub; j++) {
      const a0 = (j / (seg * sub)) * Math.PI * 2;
      const a1 = ((j + 1) / (seg * sub)) * Math.PI * 2;
      const panel = Math.floor(j / sub);
      let ci: number;
      if (spec.pattern === 'stripe') ci = panel;
      else if (spec.pattern === 'diag') ci = panel + Math.floor(i / 3);
      else if (spec.pattern === 'check') ci = panel + Math.floor(i / 4);
      else ci = panel + Math.round(Math.sin(i * 0.5 + panel * 0.6) * 1.5);
      let c = onTrim ? trimC : skin[((ci % skin.length) + skin.length) % skin.length];
      c = jit(c, i * 17 + j * 5.3, 0.045);
      const q = (r: number, a: number, t: number) => [Math.sin(a) * r, t, Math.cos(a) * r];
      quad(m, q(r0, a0, t0), q(r0, a1, t0), q(r1, a1, t1), q(r1, a0, t1), c);
    }
  }
  m.bodyUv = null;
  // the top: a gold collar and a finial
  const topR = radiusAt(P, 0.965);
  ring(m, 0, 0.955, 0, topR * 1.15, topR * 1.05, 0.03, 0, Math.PI * 2, 14, trimC);
  sphere(m, 0, 1.0, 0, 0.022, trimC, 1, 1, 1, 6);
  // --- the door: an arch in dark wood with a warm lit inside, a step, a scalloped awning
  const door = spec.door;
  const rDoor = radiusAt(P, door.h * 0.5);
  const wood = col(door.wood);
  const dz = rDoor + 0.004;
  const hw = door.w / 2;
  const arc = 8;
  const archPts: number[][] = [];
  for (let i = 0; i <= arc; i++) {
    const a = (i / arc) * Math.PI;
    archPts.push([Math.cos(a) * hw, door.h - hw + Math.sin(a) * hw]);
  }
  const front = (x: number, y: number, off: number) => {
    // a flat plate that follows the body's slope: its depth is the body radius at that height less the door's half width
    const r = radiusAt(P, Math.min(0.95, Math.max(0.0, y)));
    return [x, y, Math.sqrt(Math.max(0, r * r - hw * hw)) + off + 0.03];
  };
  // frame (wood) then the lit inside
  for (let i = 0; i < arc; i++) {
    const a = archPts[i];
    const b = archPts[i + 1];
    const mk = (s: number) => [archPts[i][0] * s, archPts[i][1]];
    void mk;
    quad(m, front(a[0], a[1], 0.012), front(b[0], b[1], 0.012), front(b[0] * 0.78, b[1] * 0.9 + 0.01, 0.014), front(a[0] * 0.78, a[1] * 0.9 + 0.01, 0.014), wood);
    tri(m, front(a[0] * 0.78, a[1] * 0.9 + 0.01, 0.014), front(b[0] * 0.78, b[1] * 0.9 + 0.01, 0.014), front(0, door.h * 0.55, 0.014), jit(wood, i, 0.06));
  }
  quad(m, front(-hw, 0.0, 0.012), front(-hw * 0.78, 0.0, 0.014), front(-hw * 0.78, door.h - hw, 0.014), front(-hw, door.h - hw, 0.012), wood);
  quad(m, front(hw * 0.78, 0.0, 0.014), front(hw, 0.0, 0.012), front(hw, door.h - hw, 0.012), front(hw * 0.78, door.h - hw, 0.014), wood);
  quad(m, front(-hw * 0.78, 0.0, 0.014), front(hw * 0.78, 0.0, 0.014), front(hw * 0.78, door.h - hw, 0.014), front(-hw * 0.78, door.h - hw, 0.014), jit(wood, 3, 0.06));
  // a round lit window in the door (warm gold), with a cream ring
  {
    const wy = door.h - hw * 0.75;
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const a1 = ((i + 1) / 12) * Math.PI * 2;
      const p = (a: number, rad: number) => front(Math.cos(a) * rad, wy + Math.sin(a) * rad, 0.02);
      tri(m, front(0, wy, 0.022), p(a0, hw * 0.42), p(a1, hw * 0.42), col(door.light));
      quad(m, p(a0, hw * 0.42), p(a1, hw * 0.42), p(a1, hw * 0.55), p(a0, hw * 0.55), col('#f4ead2'));
    }
  }
  // a mullion and a round handle
  // the step
  ring(m, 0, 0, rDoor + 0.05, 0.085, 0.075, 0.018, -Math.PI / 2, Math.PI / 2, 8, col('#e9d8bd'), true);
  // the awning: a striped, scalloped half-cone over the door
  const [aw1, aw2] = spec.awning.map(col);
  const ay = door.h + 0.035;
  const ar = door.w * 0.78;
  const rAw = radiusAt(P, ay);
  const stripes = spec.hero ? 12 : 8;
  for (let i = 0; i < stripes; i++) {
    const a0 = -Math.PI / 2 + (i / stripes) * Math.PI;
    const a1 = -Math.PI / 2 + ((i + 1) / stripes) * Math.PI;
    const c = i % 2 ? aw1 : aw2;
    const at = (r: number, a: number, y: number) => [Math.sin(a) * r, y, rDoor + Math.cos(a) * r * 0.0 + 0.0 + (Math.cos(a) * r)];
    void at;
    const surf = (a: number, r: number, y: number) => [Math.sin(a) * r * 1.0, y, rAw - 0.012 + Math.cos(a) * r];
    quad(m, surf(a0, 0.01, ay + 0.03), surf(a1, 0.01, ay + 0.03), surf(a1, ar, ay - 0.045), surf(a0, ar, ay - 0.045), jit(c, i, 0.03));
    // the scallop
    tri(m, surf(a0, ar, ay - 0.045), surf(a1, ar, ay - 0.045), surf((a0 + a1) / 2, ar * 1.02, ay - 0.085), c);
  }
  // --- round windows with a cream ring, glass and a flower box
  const winY = Math.min(0.62, door.h + 0.2);
  for (let k = 0; k < spec.windows; k++) {
    const ang = spec.windows === 1 ? Math.PI * 0.62 : (k === 0 ? 1 : -1) * Math.PI * 0.42;
    const rr = radiusAt(P, winY);
    const cx = Math.sin(ang) * (rr + 0.006);
    const cz = Math.cos(ang) * (rr + 0.006);
    const wr = 0.052;
    const nx = Math.sin(ang);
    const nz = Math.cos(ang);
    const tx = nz;
    const tz = -nx;
    const disc = (rad: number, off: number, c: THREE.Color) => {
      for (let i = 0; i < 12; i++) {
        const a0 = (i / 12) * Math.PI * 2;
        const a1 = ((i + 1) / 12) * Math.PI * 2;
        const pt = (a: number): number[] => [cx + tx * Math.cos(a) * rad + nx * off, winY + Math.sin(a) * rad, cz + tz * Math.cos(a) * rad + nz * off];
        tri(m, [cx + nx * off, winY, cz + nz * off], pt(a0), pt(a1), c);
      }
    };
    disc(wr * 1.35, 0.004, col('#f4ead2'));
    disc(wr, 0.008, col('#f6c776'));
    disc(wr * 0.55, 0.01, col('#ffe9a8'));
    if (spec.hero || k === 0) {
      // flower box
      rod(m, [cx + tx * -wr * 1.2 + nx * 0.02, winY - wr * 1.4, cz + tz * -wr * 1.2 + nz * 0.02], [cx + tx * wr * 1.2 + nx * 0.02, winY - wr * 1.4, cz + tz * wr * 1.2 + nz * 0.02], 0.012, col('#b98055'));
      for (let f = -1; f <= 1; f++) sphere(m, cx + tx * f * wr * 0.8 + nx * 0.03, winY - wr * 1.25, cz + tz * f * wr * 0.8 + nz * 0.03, 0.017, col(f % 2 ? '#f08aa0' : '#f4cf5c'), 1, 1, 1, 4);
    }
  }
  // --- the basket-like balcony ring: woven basket, railing, potted flowers
  if (spec.balcony) {
    const by = spec.balcony.y;
    const br = radiusAt(P, by) + (spec.balcony.wide ? 0.07 : 0.05);
    const basket = col('#c9a06a');
    ring(m, 0, by - 0.03, 0, br * 0.97, br, 0.032, 0, Math.PI * 2, 24, basket);
    // floor of the balcony: a thin disc ring between the body and the rim
    for (let i = 0; i < 24; i++) {
      const a0 = (i / 24) * Math.PI * 2;
      const a1 = ((i + 1) / 24) * Math.PI * 2;
      const r0 = radiusAt(P, by) * 0.99;
      quad(m, [Math.sin(a0) * r0, by + 0.01, Math.cos(a0) * r0], [Math.sin(a1) * r0, by + 0.01, Math.cos(a1) * r0], [Math.sin(a1) * br, by + 0.01, Math.cos(a1) * br], [Math.sin(a0) * br, by + 0.01, Math.cos(a0) * br], col('#a9794a'));
    }
    const post = spec.hero ? 24 : 16;
    for (let i = 0; i < post; i++) {
      const a = (i / post) * Math.PI * 2;
      rod(m, [Math.sin(a) * br, by + 0.01, Math.cos(a) * br], [Math.sin(a) * br, by + 0.06, Math.cos(a) * br], 0.003, col('#a07850'));
    }
    ring(m, 0, by + 0.06, 0, br * 1.0, br * 1.0, 0.006, 0, Math.PI * 2, 24, col('#a07850'));
    const pots = spec.hero ? 16 : 7;
    for (let i = 0; i < pots; i++) {
      const a = (i / pots) * Math.PI * 2 + 0.3;
      sphere(m, Math.sin(a) * (br - 0.012), by + 0.06, Math.cos(a) * (br - 0.012), 0.022, col(i % 3 === 0 ? '#f08aa0' : i % 3 === 1 ? '#b79de0' : '#f4cf5c'), 1, 0.9, 1, 4);
    }
  }
  // --- ties: ropes from the body to stakes in the ground
  const ropeC = col('#8a6a4a');
  for (let k = 0; k < spec.ties; k++) {
    const a = (k / spec.ties) * Math.PI * 2 + 0.7;
    const yy = 0.5;
    const rb = radiusAt(P, yy);
    const rs = radiusAt(P, 0) + 0.16;
    rod(m, [Math.sin(a) * rb, yy, Math.cos(a) * rb], [Math.sin(a) * rs, 0.012, Math.cos(a) * rs], 0.0035, ropeC);
    rod(m, [Math.sin(a) * rs, 0.0, Math.cos(a) * rs], [Math.sin(a) * rs, 0.04, Math.cos(a) * rs], 0.009, col('#6b4a3a'));
  }
  // bunting ring (hero): little triangles round the waist above the balcony
  if (spec.hero) {
    const by = 0.62;
    const br = radiusAt(P, by) + 0.012;
    const cs = ['#f08aa0', '#f4cf5c', '#8fd3c2', '#b79de0'].map(col);
    for (let i = 0; i < 24; i++) {
      const a0 = (i / 24) * Math.PI * 2;
      const a1 = ((i + 0.8) / 24) * Math.PI * 2;
      tri(m, [Math.sin(a0) * br, by, Math.cos(a0) * br], [Math.sin(a1) * br, by, Math.cos(a1) * br], [Math.sin((a0 + a1) / 2) * (br + 0.01), by - 0.035, Math.cos((a0 + a1) / 2) * (br + 0.01)], cs[i % 4]);
    }
  }
  // --- the rope net (gold meridians and rings), the ribbons hanging from the top, the polka dots, barrels of flowers at the door, a sign
  if (spec.net) {
    const gold = col('#d9b46a');
    for (let k = 0; k < spec.net.meridians; k++) {
      const a = (k / spec.net.meridians) * Math.PI * 2 + 0.2;
      for (let i = 1; i < rows - 1; i++) {
        const t0 = ts[i];
        const t1 = ts[i + 1];
        const r0 = radiusAt(P, t0) + 0.006;
        const r1 = radiusAt(P, t1) + 0.006;
        const w = 0.0035;
        const sx = Math.cos(a) * w;
        const sz = -Math.sin(a) * w;
        quad(m, [Math.sin(a) * r0 - sx, t0, Math.cos(a) * r0 - sz], [Math.sin(a) * r0 + sx, t0, Math.cos(a) * r0 + sz], [Math.sin(a) * r1 + sx, t1, Math.cos(a) * r1 + sz], [Math.sin(a) * r1 - sx, t1, Math.cos(a) * r1 - sz], gold);
      }
    }
    for (const at of spec.net.rings) {
      const r = radiusAt(P, at) + 0.006;
      ring(m, 0, at - 0.004, 0, r, r, 0.008, 0, Math.PI * 2, 28, gold);
    }
  }
  if (spec.dots) {
    const dotC = col('#fff6e2');
    for (let k = 0; k < 46; k++) {
      const t = 0.3 + ((k * 0.6180339) % 1) * 0.55;
      const a = k * 2.399963;
      const r = radiusAt(P, t) + 0.004;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      const nx = Math.sin(a);
      const nz = Math.cos(a);
      const tx = nz;
      const tz = -nx;
      const dr = 0.026 + ((k * 7) % 3) * 0.006;
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2;
        const a1 = ((i + 1) / 8) * Math.PI * 2;
        tri(m, [x, t, z], [x + tx * Math.cos(a0) * dr, t + Math.sin(a0) * dr, z + tz * Math.cos(a0) * dr], [x + tx * Math.cos(a1) * dr, t + Math.sin(a1) * dr, z + tz * Math.cos(a1) * dr], dotC);
      }
    }
  }
  if (spec.ribbons) {
    spec.ribbons.forEach((hex, k) => {
      const a = (k / spec.ribbons!.length) * Math.PI * 2 + 0.5;
      const c = col(hex);
      let prev: number[][] | null = null;
      const L = 8;
      for (let i = 0; i <= L; i++) {
        const t = 0.93 - (i / L) * 0.55;
        const r = radiusAt(P, t) + 0.02 + Math.sin(i * 0.9 + k) * 0.012;
        const aa = a + Math.sin(i * 0.7 + k * 2) * 0.05;
        const w = 0.012 + (i / L) * 0.016;
        const x = Math.sin(aa) * r;
        const z = Math.cos(aa) * r;
        const cur = [[x - Math.cos(aa) * w, t, z + Math.sin(aa) * w], [x + Math.cos(aa) * w, t, z - Math.sin(aa) * w]];
        if (prev) quad(m, prev[0], prev[1], cur[1], cur[0], jit(c, i * 3 + k, 0.05));
        prev = cur;
      }
    });
  }
  // flower barrels either side of the door (the concept art's pots)
  for (const sx of [-1, 1]) {
    const bx = sx * (spec.door.w * 0.5 + 0.055);
    const bz = Math.sqrt(Math.max(0, rDoor * rDoor - bx * bx)) + 0.045;
    ring(m, bx, 0, bz, 0.03, 0.032, 0.05, 0, Math.PI * 2, 8, col('#b98055'));
    for (let f = 0; f < 5; f++) sphere(m, bx + Math.sin(f * 1.9) * 0.02, 0.06 + (f % 2) * 0.012, bz + Math.cos(f * 1.9) * 0.02, 0.016, col(['#f08aa0', '#b79de0', '#f4cf5c', '#fbf0dc', '#8fc477'][f]), 1, 0.9, 1, 4);
  }
  if (spec.sign) {
    const sx = -(spec.door.w * 0.5 + 0.12);
    const sz = Math.sqrt(Math.max(0, rDoor * rDoor - sx * sx)) + 0.02;
    rod(m, [sx, 0.3, sz], [sx - 0.0, 0.3, sz + 0.1], 0.004, col('#3b2a22'));
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const a1 = ((i + 1) / 12) * Math.PI * 2;
      const c = (a: number): number[] => [sx + Math.cos(a) * 0.04, 0.27 + Math.sin(a) * 0.04, sz + 0.1];
      tri(m, [sx, 0.27, sz + 0.1], c(a0), c(a1), col('#c8975a'));
      tri(m, [sx, 0.27, sz + 0.1], c(a1), c(a0), col('#c8975a'));
    }
  }
  // --- the pennant on the finial
  rod(m, [0, 1.0, 0], [0, 1.08, 0], 0.004, col('#6b4a3a'));
  const fc = col(spec.flag);
  tri(m, [0, 1.08, 0], [0.07, 1.065, 0.0], [0, 1.045, 0], fc);
  tri(m, [0, 1.08, 0], [0, 1.045, 0], [0.07, 1.065, 0.0], fc);
  // wind every triangle outward (away from the axis; the horizontal ones upward), so the toon light and the ink hull agree
  for (let i = 0; i < m.pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = m.pos.slice(i, i + 9);
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3;
    const rl = Math.hypot(mx, mz);
    const nl = Math.hypot(nx, ny, nz) || 1;
    const radial = rl > 1e-4 ? (nx * mx + nz * mz) / (rl * nl) : 0;
    const flip = Math.abs(radial) > 0.25 ? radial < 0 : ny < 0;
    if (flip) {
      for (let k = 0; k < 3; k++) {
        const t = m.pos[i + 3 + k];
        m.pos[i + 3 + k] = m.pos[i + 6 + k];
        m.pos[i + 6 + k] = t;
      }
      const o = (i / 9) * 6;
      for (let k = 0; k < 2; k++) {
        const t = m.uv[o + 2 + k];
        m.uv[o + 2 + k] = m.uv[o + 4 + k];
        m.uv[o + 4 + k] = t;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(m.col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
  g.computeVertexNormals();
  // the body's face normals are flat: smooth them across the painted facets only for the ink hull
  addSmoothNormals(g);
  return g;
}

/** the family: 0 = My Shop (hero), 1..3 = the ordinary shops */
export const HOUSES: HouseSpec[] = [
  {
    name: 'hero',
    profile: [[0, 0.3], [0.06, 0.36], [0.2, 0.42], [0.38, 0.41], [0.55, 0.34], [0.68, 0.22], [0.78, 0.15], [0.86, 0.15], [0.94, 0.11], [1, 0]],
    skin: ['#f4aab5', '#fcefd6', '#a9c9e2', '#fcefd6', '#c9b5e8', '#fcefd6'],
    panels: 18,
    pattern: 'stripe',
    trim: { colour: '#dcb35e', at: [0.3, 0.72] },
    awning: ['#f4a9b6', '#fff6e8'],
    door: { w: 0.19, h: 0.29, wood: '#a8703f', light: '#ffd990' },
    windows: 2,
    balcony: { y: 0.46, wide: true },
    ties: 4,
    flag: '#f08aa0',
    hero: true,
    net: { meridians: 9, rings: [0.5, 0.82] },
    ribbons: ['#f6c0c8', '#fcefd6', '#b4d0e6', '#f6c0c8', '#fcefd6'],
    sign: true,
  },
  {
    name: 'plump',
    profile: [[0, 0.26], [0.06, 0.36], [0.2, 0.43], [0.4, 0.44], [0.6, 0.4], [0.78, 0.29], [0.91, 0.15], [0.98, 0.06], [1, 0]],
    skin: ['#f6b7c0', '#fcefd6', '#b4cfe6', '#fcefd6'],
    panels: 10,
    pattern: 'diag',
    trim: { colour: '#dcb35e', at: [0.28] },
    awning: ['#f08a8e', '#fff6e8'],
    door: { w: 0.15, h: 0.26, wood: '#a8703f', light: '#ffd990' },
    windows: 1,
    balcony: { y: 0.5, wide: false },
    ties: 3,
    flag: '#f4a0a8',
    net: { meridians: 6, rings: [0.56] },
    ribbons: ['#f6c0c8', '#b4d0e6'],
  },
  {
    name: 'squat',
    profile: [[0, 0.32], [0.08, 0.41], [0.24, 0.44], [0.4, 0.4], [0.52, 0.3], [0.62, 0.2], [0.72, 0.18], [0.84, 0.19], [0.95, 0.1], [1, 0]],
    skin: ['#a8dcc4', '#bfe6d2', '#a1d6c0'],
    panels: 14,
    pattern: 'wave',
    trim: { colour: '#f6b7c0', at: [0.26, 0.4] },
    awning: ['#f08a8e', '#fff6e8'],
    door: { w: 0.16, h: 0.25, wood: '#a8703f', light: '#ffe2a0' },
    windows: 2,
    balcony: { y: 0.6, wide: false },
    ties: 3,
    flag: '#7fc4b4',
    dots: true,
    net: { meridians: 7, rings: [] },
    ribbons: ['#f6c0c8', '#fcefd6', '#b4d0e6'],
  },
  {
    name: 'slim',
    profile: [[0, 0.22], [0.06, 0.29], [0.2, 0.35], [0.4, 0.34], [0.6, 0.27], [0.78, 0.17], [0.92, 0.08], [1, 0]],
    skin: ['#c9b5e8', '#fff2c8', '#b29ee0', '#fff2c8'],
    panels: 12,
    pattern: 'stripe',
    trim: { colour: '#dcb35e', at: [0.32, 0.78] },
    awning: ['#b4a2e2', '#fff6e8'],
    door: { w: 0.13, h: 0.3, wood: '#a8703f', light: '#ffd990' },
    windows: 1,
    balcony: { y: 0.58, wide: false },
    ties: 3,
    flag: '#c9b5e8',
    net: { meridians: 6, rings: [0.64] },
    ribbons: ['#fcefd6', '#c9b5e8'],
  },
];

export function buildHouses(): THREE.BufferGeometry[] {
  return HOUSES.map(buildHouse);
}
export { mergeGeometries };
