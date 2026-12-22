import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The starter DEFAULT catalog's six items, built by code (no paid generation, no texture): low-poly, vertex-coloured pastel parts merged into ONE geometry per item, so one item = one draw (instanced
 * for all its copies) and one shared toon material for every item. Each stands with its origin at the centre of its base, about 0.4 to 1.1 avatar heights tall.
 * They are PLACEHOLDERS that prove the system; generated models replace them later (the ids stay, `shape` changes from a code key to a GLB path).
 * Pure three (no DOM, no WebGL): the triangle counts are measured in the tests against lib/moon3d/placementCatalog.ts.
 */
type Part = { g: THREE.BufferGeometry; c: THREE.ColorRepresentation; m?: THREE.Matrix4; jit?: number };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
const at = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));

/** merge coloured parts into one non-indexed geometry (position, normal, colour): a tiny per-part brightness jitter gives the hand-painted unevenness */
function build(parts: Part[]): THREE.BufferGeometry {
  const col = new THREE.Color();
  const gs = parts.map((p, i) => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
    g.deleteAttribute('uv');
    if (p.m) g.applyMatrix4(p.m);
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    col.set(p.c);
    const k = 1 + (((i * 7919) % 13) / 13 - 0.5) * (p.jit ?? 0.08);
    for (let v = 0; v < n; v++) { a[v * 3] = col.r * k; a[v * 3 + 1] = col.g * k; a[v * 3 + 2] = col.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  });
  const out = mergeGeometries(gs, false)!;
  gs.forEach((g) => g.dispose());
  parts.forEach((p) => p.g.dispose());
  return ground(out);
}
/** stand the geometry on y = 0 (its lowest point) and compute its bounds */
function ground(out: THREE.BufferGeometry): THREE.BufferGeometry {
  out.computeBoundingBox();
  out.translate(0, -out.boundingBox!.min.y, 0);
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
const sph = (r: number, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt: number, rb: number, h: number, n = 10) => new THREE.CylinderGeometry(rt, rb, h, n, 1);
const star = (R: number, r: number, depth: number) => {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; (i ? sh.lineTo : sh.moveTo).call(sh, Math.cos(a) * rr, Math.sin(a) * rr); }
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, steps: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
};
const crescent = (R: number, depth: number) => {
  const sh = new THREE.Shape();
  sh.absarc(0, 0, R, 0.55, Math.PI * 2 - 0.55, false);
  sh.absarc(R * 0.42, 0, R * 0.8, Math.PI * 2 - 0.75, 0.75, true);
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return g;
};

const CREAM = '#fff1e0', PINK = '#f6c3cf', PINK2 = '#f0a9bd', YEL = '#ffe08a', LAV = '#cfc3f0', LAV2 = '#b3a5e0', MINT = '#bfe3cc', WOOD = '#d9b98a', WOOD2 = '#c29a68', INK = '#6b4a2e', SKY = '#bfe0f2', ORANGE = '#f6b98a';

/** 1. くものクッション: a cluster of five squashed puffs */
const cloudPuff = () => build([
  { g: sph(0.26, 12, 8), c: CREAM, m: at(0, 0.15, 0, 1.25, 0.72, 1.2) },
  { g: sph(0.21, 12, 8), c: '#fffaf0', m: at(0.28, 0.13, 0.05, 1.1, 0.7, 1.1) },
  { g: sph(0.21, 12, 8), c: '#fdeee2', m: at(-0.27, 0.13, 0.08, 1.1, 0.7, 1.1) },
  { g: sph(0.19, 12, 8), c: '#fffaf0', m: at(0.08, 0.14, -0.27, 1.1, 0.7, 1.1) },
  { g: sph(0.17, 12, 8), c: PINK, m: at(0.02, 0.26, 0.04, 1, 0.7, 1) },
]);
/** 2. ほしのぬいぐるみ: a plush star (thick extruded star, two eyes) on a little stand */
const plushStar = () => build([
  { g: cyl(0.16, 0.2, 0.05, 10), c: WOOD, m: at(0, 0.025, 0) },
  { g: cyl(0.025, 0.025, 0.3, 6), c: WOOD2, m: at(0, 0.19, 0) },
  { g: star(0.36, 0.18, 0.2), c: YEL, m: at(0, 0.62, 0) },
  { g: star(0.3, 0.15, 0.06), c: '#ffefae', m: at(0, 0.62, 0.12) },
  { g: sph(0.028, 6, 4), c: INK, m: at(-0.07, 0.62, 0.16) },
  { g: sph(0.028, 6, 4), c: INK, m: at(0.07, 0.62, 0.16) },
  { g: sph(0.03, 6, 4), c: PINK2, m: at(-0.13, 0.57, 0.15, 1, 0.7, 0.5) },
  { g: sph(0.03, 6, 4), c: PINK2, m: at(0.13, 0.57, 0.15, 1, 0.7, 0.5) },
]);
/** 3. つきのランタン: a lamp post with a crescent moon hanging from its arm (warm colour only: no emissive, no glow) */
const moonLantern = () => build([
  { g: cyl(0.2, 0.24, 0.07, 12), c: LAV2, m: at(0, 0.035, 0) },
  { g: cyl(0.04, 0.05, 1.0, 8), c: LAV, m: at(0, 0.55, 0) },
  { g: sph(0.07, 8, 6), c: LAV2, m: at(0, 1.07, 0) },
  { g: cyl(0.025, 0.025, 0.32, 6), c: LAV, m: at(0.15, 1.04, 0, 1, 1, 1, 0, 0, Math.PI / 2) },
  { g: cyl(0.008, 0.008, 0.12, 4), c: INK, m: at(0.3, 0.97, 0) },
  { g: crescent(0.15, 0.07), c: YEL, m: at(0.3, 0.8, 0, 1, 1, 1, 0, 0, 0.5) },
  { g: sph(0.05, 8, 6), c: '#ffe9a8', m: at(0.33, 0.8, 0) },
]);
/** 4. ぬいめのプフ: a stitched pouf, a rounded drum with two dark stitch rings and a button */
const pouf = () => {
  const prof: THREE.Vector2[] = [];
  const P: [number, number][] = [[0, 0], [0.3, 0.0], [0.38, 0.05], [0.41, 0.14], [0.41, 0.26], [0.37, 0.36], [0.28, 0.41], [0, 0.42]];
  P.forEach(([x, y]) => prof.push(new THREE.Vector2(x, y)));
  return build([
    { g: new THREE.LatheGeometry(prof, 14), c: PINK, m: at(0, 0, 0) },
    { g: new THREE.TorusGeometry(0.405, 0.012, 4, 20), c: INK, m: at(0, 0.2, 0, 1, 1, 1, Math.PI / 2) },
    { g: new THREE.TorusGeometry(0.3, 0.012, 4, 18), c: INK, m: at(0, 0.4, 0, 1, 1, 1, Math.PI / 2) },
    { g: sph(0.05, 8, 6), c: PINK2, m: at(0, 0.42, 0, 1, 0.6, 1) },
  ]);
};
/** 5. ミニわくせい: a banded little planet with a ring, on a wooden stand */
const planetSign = () => {
  const g = sph(0.3, 14, 10);
  const pos = g.attributes.position, colors: number[] = [];
  const bands = ['#f3d9a8', '#e9b88a', '#f6e3c3', '#d99a78', '#f3d9a8'].map((c) => new THREE.Color(c));
  for (let i = 0; i < pos.count; i++) { const k = Math.max(0, Math.min(4, Math.floor(((pos.getY(i) / 0.3 + 1) / 2) * 5))); colors.push(bands[k].r, bands[k].g, bands[k].b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // the planet is built outside build() (its own band colours): the other parts are coloured by build(), then both are merged
  const base = build([
    { g: cyl(0.2, 0.26, 0.06, 12), c: WOOD, m: at(0, 0.03, 0) },
    { g: cyl(0.025, 0.03, 0.4, 6), c: WOOD2, m: at(0, 0.25, 0) },
    { g: new THREE.TorusGeometry(0.46, 0.035, 3, 24), c: '#f3e6c8', m: at(0, 0.82, 0, 1, 1, 0.35, Math.PI / 2 - 0.35, 0, 0.2) },
  ]);
  const gi = g.toNonIndexed(); gi.deleteAttribute('uv'); gi.applyMatrix4(at(0, 0.82, 0));
  const out = mergeGeometries([base, gi], false)!;
  base.dispose(); gi.dispose(); g.dispose();
  return ground(out);
};
/** 6. つきのはな: a clay pot with three moon flowers (round petals round a yellow heart) */
const flowerPot = () => {
  const prof = [[0, 0], [0.17, 0], [0.24, 0.26], [0.27, 0.28], [0.27, 0.32], [0.22, 0.32], [0.22, 0.29], [0, 0.29]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts: Part[] = [
    { g: new THREE.LatheGeometry(prof, 12), c: ORANGE },
    { g: cyl(0.22, 0.22, 0.01, 12), c: '#8a6a4e', m: at(0, 0.3, 0) },
  ];
  ([[-0.1, 0.5, 0.0, 0.2], [0.11, 0.62, 0.03, -0.15], [0.0, 0.43, 0.1, 0.0]] as const).forEach(([x, h, z, tilt]) => {
    parts.push({ g: cyl(0.014, 0.016, h, 5), c: '#8fcf9c', m: at(x * 0.7, 0.3 + h / 2, z * 0.7, 1, 1, 1, tilt * 0.3, 0, tilt) });
    const hx = x * 0.7 + Math.sin(tilt) * h * 0.5 * 0, hy = 0.3 + h + 0.02;
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; parts.push({ g: sph(0.06, 6, 4), c: k % 2 ? '#fff6d6' : '#ffffff', m: at(hx + Math.cos(a) * 0.075, hy, z * 0.7 + Math.sin(a) * 0.075, 1, 0.5, 1) }); }
    parts.push({ g: sph(0.05, 6, 4), c: YEL, m: at(hx, hy + 0.01, z * 0.7) });
  });
  parts.push({ g: new THREE.ConeGeometry(0.07, 0.14, 4), c: MINT, m: at(0.14, 0.36, -0.1, 1, 1, 0.4, 0, 0, -0.5) });
  parts.push({ g: new THREE.ConeGeometry(0.07, 0.14, 4), c: MINT, m: at(-0.16, 0.36, 0.06, 1, 1, 0.4, 0, 0, 0.5) });
  return build(parts);
};

export const SHAPES: Record<string, () => THREE.BufferGeometry> = { cloudPuff, plushStar, moonLantern, pouf, planetSign, flowerPot };
export const trisOf = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
export const bytesOf = (g: THREE.BufferGeometry) => Object.values(g.attributes).reduce((s, a) => s + (a as THREE.BufferAttribute).array.byteLength, 0) + (g.index ? g.index.array.byteLength : 0);
void SKY;
