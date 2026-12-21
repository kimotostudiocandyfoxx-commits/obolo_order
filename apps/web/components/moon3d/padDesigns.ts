import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './paint';
import type { PadVariant } from '@/lib/moon3d/summon';

/**
 * The summon pad's DESIGNS (?pad=1..6): each is ONE merged stone mesh (vertex colours + the shared painted stone texture, <= ~1.6k triangles) and a list of vision marks
 * for the shared instanced brush-mark draw (SummonPad.tsx documents the instance layout). Palette: cream, pink, lavender (the quilt floor, Bati, Bluena); no glow.
 *   1 stone dish: rune ring, a pink inlay band, stitched dashes, concentric brush rings turning over it
 *   2 cushion: a round quilted cloud pillow with a stitched rim and a small crescent bench seat behind it
 *   3 moon gate: a flat stone floor with soft runes and a standing crescent arch (a veil of strokes in the gate)
 *   4 moon-phase dial: a round stone with 8 painted moon phases on the rim; the one for the chosen friend takes its colour (uSel)
 *   5 shell: a big open clam of cloud, the hologram rises out of it
 *   6 sky pond: a painted sky disc in a pebble ring; figures appear as reflections (the pad draws mirrored copies) then rise
 */
export type Design = {
  geo: THREE.BufferGeometry;
  /** where the feet stand (avatar heights above the pad's origin) */
  top: number;
  /** [aP x4 (x y z type), aQ x4 (w h rot group), aR x4 (seed speed p1 p2)] */
  inst: number[][];
  /** the holograms are mirrored under the surface (the pond) */
  reflect: boolean;
  /** has moon-phase discs (they read uSel) */
  dial: boolean;
};

export function paintVerts(g: THREE.BufferGeometry, c: THREE.Color | ((x: number, y: number, z: number) => THREE.Color), jitter = 0, seed = 1) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3), r = rng(seed), p = g.attributes.position;
  for (let i = 0; i < n; i++) {
    const col = typeof c === 'function' ? c(p.getX(i), p.getY(i), p.getZ(i)) : c;
    const j = (1 + (r() - 0.5) * jitter) * 0.8; // the plaza's flat light is bright: 0.8 keeps the cream from washing out against the pale quilt
    a[i * 3] = col.r * j; a[i * 3 + 1] = col.g * j; a[i * 3 + 2] = col.b * j;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const CREAM = C(0.98, 0.9, 0.8), PINK = C(1, 0.8, 0.86), LILAC = C(0.74, 0.7, 0.92), INKL = C(0.4, 0.34, 0.62), WHITE = C(1, 0.97, 0.96);
const lathe = (pts: [number, number][], seg = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, Math.min(1, Math.max(0, t)));

/** painted dashes on a ring (flat little boxes): tangential = stitches, radial = runes */
function dashRing(radius: number, y: number, n: number, seed: number, col: THREE.Color, o: { tangential?: boolean; len?: [number, number]; wid?: number } = {}): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], r = rng(seed), [l0, l1] = o.len ?? [0.08, 0.18];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.05;
    const len = l0 + r() * (l1 - l0), wid = (o.wid ?? 0.03) * (0.8 + r() * 0.5);
    const b = new THREE.BoxGeometry(wid, 0.012, len);
    b.rotateY(o.tangential ? -a : -a + Math.PI / 2 + (r() < 0.5 ? 0 : Math.PI / 2));
    b.translate(Math.cos(a) * radius, y, Math.sin(a) * radius);
    out.push(paintVerts(b, col, 0.12, seed + i));
  }
  return out;
}
const puff = (x: number, y: number, z: number, s: number, sy: number, col: THREE.Color, seed: number) => {
  const g = new THREE.SphereGeometry(s, 9, 6); g.scale(1.2, sy, 1.2); g.translate(x, y, z);
  return paintVerts(g, col, 0.08, seed);
};

export function buildDesign(v: PadVariant, R: number, light: boolean): Design {
  const parts: THREE.BufferGeometry[] = [];
  const inst: number[][] = [];
  const rr = rng(77 + v);
  const add = (type: number, x: number, y: number, z: number, w: number, h: number, rot: number, g: number, seed: number, speed: number, p1: number, p2: number) => inst.push([x, y, z, type, w, h, rot, g, seed, speed, p1, p2]);
  const dabs = (n: number, y: number, spread: number) => { for (let i = 0; i < n; i++) add(2, 0, y, 0, 0.07 + rr() * 0.08, spread * (0.5 + rr() * 0.8), 0, 0, rr(), 0.1 + rr() * 0.12, 0, 0.9); };
  const streaks = (n: number, y: number, spread: number, hh = 0.7) => { for (let i = 0; i < n; i++) add(1, (rr() - 0.5) * spread, y, (rr() - 0.5) * spread, 0.09 + rr() * 0.08, hh * (0.6 + rr() * 0.7), 0, 0, rr(), 0.1 + rr() * 0.1, 0, 0.85); };
  const ring = (r: number, y: number, speed: number, ratio = 0.8, p2 = 0.5) => add(0, 0, y, 0, r, ratio, rr() * 6, 0, rr(), speed, 0, p2);
  let top = 0.2, reflect = false, dial = false;

  if (v === 1) {
    // stone dish: rolled rim, a pink inlay band in the hollow, rune ring on the rim, stitch dashes round the inlay
    const g = lathe([[0, 0], [R, 0], [R * 1.03, 0.08], [R * 0.99, 0.16], [R * 0.91, 0.21], [R * 0.76, 0.19], [R * 0.5, 0.16], [0, 0.15]]);
    parts.push(paintVerts(g, (x, y, z) => { const d = Math.hypot(x, z) / R; return d > 0.9 ? mix(CREAM, WHITE, 0.4) : d > 0.52 && d < 0.74 && y > 0.14 ? PINK : CREAM; }, 0.05, 3));
    parts.push(...dashRing(R * 0.83, 0.216, 18, 7, INKL, { len: [0.09, 0.2] }));
    parts.push(...dashRing(R * 0.5, 0.162, 14, 9, C(0.78, 0.5, 0.62), { tangential: true, len: [0.07, 0.1], wid: 0.026 }));
    top = 0.2;
    [0.86, 0.7, 0.55, 0.4, 0.27].forEach((r, i) => add(0, 0, 0.34 + i * 0.075, 0, r * R / 0.95, 0.78 - i * 0.03, rr() * 6, 0, rr(), (i % 2 ? -1 : 1) * (0.18 + i * 0.05), 0, 0.5));
    dabs(light ? 5 : 9, 0.25, 0.5); streaks(4, 0.4, 0.2, 0.55);
  } else if (v === 2) {
    // cushion: a quilted pillow, stitched rim, crescent bench behind
    parts.push(paintVerts(lathe([[0, 0.02], [R, 0.02], [R * 1.05, 0.12], [R * 1.03, 0.24], [R * 0.93, 0.31], [R * 0.6, 0.3], [R * 0.25, 0.27], [0, 0.26]]), (x, y, z) => { const d = Math.hypot(x, z) / R; return d > 0.88 ? PINK : mix(CREAM, WHITE, 0.3); }, 0.06, 11));
    parts.push(...dashRing(R * 0.9, 0.318, 26, 13, C(0.78, 0.48, 0.6), { tangential: true, len: [0.07, 0.1], wid: 0.028 }));
    // quilt tufts: four little buttons
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; parts.push(puff(Math.cos(a) * R * 0.45, 0.285, Math.sin(a) * R * 0.45, 0.06, 0.5, PINK, 20 + i)); }
    // the crescent bench: a fat curved pillow behind (toward -z)
    const bench = new THREE.TorusGeometry(R * 1.18, 0.17, 8, 22, Math.PI * 0.85);
    bench.rotateX(-Math.PI / 2); bench.rotateY(Math.PI / 2 + Math.PI * 0.85 / 2 + Math.PI); bench.scale(1, 0.9, 1); bench.translate(0, 0.2, 0);
    parts.push(paintVerts(bench, (x, y) => (y > 0.28 ? mix(PINK, WHITE, 0.4) : LILAC), 0.06, 17));
    top = 0.3;
    ring(R * 0.9, 0.42, 0.2, 0.84, 0.35); ring(R * 0.62, 0.5, -0.26, 0.8, 0.35);
    dabs(light ? 5 : 9, 0.32, 0.55); streaks(3, 0.32, 0.3, 0.5);
  } else if (v === 3) {
    // moon gate: a flat stone floor with runes and a standing crescent arch behind
    parts.push(paintVerts(lathe([[0, 0], [R, 0], [R * 1.02, 0.06], [R * 0.97, 0.1], [0, 0.1]]), (x, y, z) => (Math.hypot(x, z) / R > 0.86 ? WHITE : CREAM), 0.05, 5));
    parts.push(...dashRing(R * 0.84, 0.106, 16, 21, INKL, { len: [0.08, 0.17] }));
    parts.push(...dashRing(R * 0.56, 0.106, 9, 23, C(0.7, 0.5, 0.7), { len: [0.06, 0.12] }));
    const arc = Math.PI * 1.3;
    const AR = R * 0.8, ay = 0.1 + 0.45 * AR * 1.08;
    const arch = new THREE.TorusGeometry(AR, 0.12, 8, 26, arc);
    arch.rotateZ(Math.PI / 2 - arc / 2); arch.scale(1, 1.08, 1); arch.translate(0, ay, -R * 0.78);
    parts.push(paintVerts(arch, (x, y) => mix(CREAM, PINK, (y - 0.5) * 0.8), 0.07, 27));
    for (const sx of [-1, 1]) parts.push(puff(sx * AR * 0.89, 0.12, -R * 0.78, 0.2, 0.62, WHITE, 30 + sx));
    // a small crescent charm at the crown
    const crown = new THREE.TorusGeometry(0.1, 0.045, 6, 12, Math.PI * 1.3); crown.rotateZ(Math.PI * 0.85); crown.translate(0, ay + AR * 1.08 + 0.2, -R * 0.78);
    parts.push(paintVerts(crown, C(1, 0.9, 0.6), 0.05, 31));
    top = 0.1;
    // the veil: slow strokes inside the gate
    for (let i = 0; i < (light ? 5 : 9); i++) add(1, (i / 8 - 0.5) * R * 1.3, 0.15, -R * 0.74, 0.08 + rr() * 0.05, 0.6 + rr() * 0.5, 0, 0, rr(), 0.08 + rr() * 0.07, 0, 0.7);
    ring(R * 0.7, 0.2, 0.22, 0.82, 0.4); dabs(light ? 4 : 8, 0.15, 0.5);
  } else if (v === 4) {
    // moon-phase dial: a stone with 8 phase discs round the rim
    parts.push(paintVerts(lathe([[0, 0], [R, 0], [R * 1.03, 0.09], [R * 0.98, 0.19], [R * 0.9, 0.22], [R * 0.62, 0.2], [R * 0.4, 0.17], [0, 0.17]]), (x, y, z) => { const d = Math.hypot(x, z) / R; return d > 0.68 && d < 0.96 ? mix(LILAC, CREAM, 0.55) : CREAM; }, 0.05, 6));
    parts.push(...dashRing(R * 0.5, 0.176, 12, 33, C(0.75, 0.5, 0.65), { tangential: true, len: [0.06, 0.1], wid: 0.026 }));
    top = 0.2; dial = true;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 - Math.PI / 2; add(4, Math.cos(a) * R * 0.8, 0.228, Math.sin(a) * R * 0.8, 0.2, 0, -a, 0, 0.1 + k * 0.01, 0, k, 1); }
    ring(R * 0.55, 0.3, 0.2, 0.86, 0.4); dabs(light ? 4 : 7, 0.25, 0.4); streaks(3, 0.3, 0.2, 0.55);
  } else if (v === 5) {
    // shell: a scalloped cream bowl, pink inside, a lid tilted open behind it
    const bowl = lathe([[0, 0.06], [R * 0.5, 0.07], [R * 0.9, 0.14], [R * 1.06, 0.27], [R * 1.02, 0.32], [R * 0.92, 0.28], [R * 0.62, 0.15], [0, 0.12]], 32);
    const scallop = (g: THREE.BufferGeometry, amp: number) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + amp * Math.sin(a * 11); p.setX(i, x * k); p.setZ(i, z * k); } };
    scallop(bowl, 0.05);
    parts.push(paintVerts(bowl, (x, y, z) => { const d = Math.hypot(x, z) / R; return y > 0.12 && d < 0.93 ? PINK : mix(CREAM, WHITE, 0.3); }, 0.06, 41));
    const lidPts: [number, number][] = [[R * 1.03, 0], [R * 1.0, 0.14], [R * 0.78, 0.36], [R * 0.4, 0.5], [0, 0.54]];
    const lid = lathe(lidPts, 32); scallop(lid, 0.06);
    const lidIn = lathe(lidPts.map(([r, y]) => [r * 0.93, y - 0.03] as [number, number]), 32); scallop(lidIn, 0.06);
    const hinge = (g: THREE.BufferGeometry) => { g.scale(0.9, 0.9, 0.78); g.translate(0, 0, R * 0.78); g.rotateX(-1.5); g.translate(0, 0.26, -R * 0.78); };
    hinge(lid); hinge(lidIn);
    parts.push(paintVerts(lid, (x, y, z) => mix(CREAM, WHITE, (y - 0.3) * 0.4), 0.07, 43), paintVerts(lidIn, PINK, 0.05, 44));
    for (let i = 0; i < 3; i++) parts.push(puff(-0.28 + i * 0.28, 0.12, R * 0.62, 0.06, 0.9, WHITE, 50 + i));
    top = 0.14;
    ring(R * 0.7, 0.34, 0.2, 0.8, 0.4); streaks(light ? 4 : 7, 0.3, 0.5, 0.7); dabs(light ? 5 : 9, 0.3, 0.5);
  } else {
    // sky pond: a pebble ring round a painted sky disc (deep blue in the middle, lilac at the rim, a few star dabs and a pale moon)
    parts.push(paintVerts(lathe([[0, 0], [R * 1.22, 0], [R * 1.22, 0.04], [0, 0.04]], 24), C(0.93, 0.86, 0.8), 0.05, 61));
    const sky = new THREE.CircleGeometry(R * 0.9, 28); sky.rotateX(-Math.PI / 2); sky.translate(0, 0.06, 0);
    parts.push(paintVerts(sky, (x, y, z) => mix(C(0.06, 0.08, 0.36), C(0.5, 0.44, 0.82), Math.pow(Math.hypot(x, z) / (R * 0.9), 1.4)), 0.04, 62));
    for (let i = 0; i < 16; i++) { const g = new THREE.CircleGeometry(0.025 + rr() * 0.02, 5); g.rotateX(-Math.PI / 2); const a = rr() * 6.28, d = Math.sqrt(rr()) * R * 0.75; g.translate(Math.cos(a) * d, 0.066, Math.sin(a) * d); parts.push(paintVerts(g, WHITE, 0.05, 70 + i)); }
    { const g = new THREE.CircleGeometry(0.11, 12); g.rotateX(-Math.PI / 2); g.translate(-R * 0.45, 0.067, -R * 0.2); parts.push(paintVerts(g, C(1, 0.96, 0.8), 0.03, 90)); }
    const cols = [CREAM, PINK, LILAC, WHITE];
    for (let i = 0; i < 17; i++) { const a = (i / 17) * Math.PI * 2, s = 0.17 + rr() * 0.07; const g = new THREE.SphereGeometry(s, 8, 5); g.scale(1.25, 0.55, 1.05); g.rotateY(a); g.translate(Math.cos(a) * R * 1.04, 0.1, Math.sin(a) * R * 1.04); parts.push(paintVerts(g, cols[i % 4], 0.1, 100 + i)); }
    top = 0.07; reflect = true;
    [0.3, 0.55, 0.8].forEach((r, i) => ring(r * R, 0.1, (i % 2 ? -1 : 1) * 0.12, 0.9, 0.3));
    dabs(light ? 4 : 7, 0.12, 0.5);
  }
  const geo = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return { geo, top, inst, reflect, dial };
}
