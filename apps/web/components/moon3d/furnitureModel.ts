import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { defaultLayout, themeOf, yawOf, type FurnLayout } from '@/lib/moon3d/furnitureLayout';
import { FURNITURE, FURN_SCALE, spotOf, type FurnitureDef, type FurnitureState, type FurnitureTheme } from '@/lib/moon3d/furniture';

/**
 * The 8 default furniture pieces of the Moon, built by CODE (placeholders: simple, cute, vertex-coloured pastel parts, no texture, no paid generation). ALL eight, at their spots and in their state (awake or
 * sleeping), are merged into ONE geometry: one draw, one shared toon material, about 3,000 triangles (tests measure it). A sleeping piece is a dim base under a soft night-blue cloth (no details, so nothing
 * on it looks usable). Real models replace the awake shapes one by one later (design/spec/moon-core/FURNITURE-LAUNCH.md section 9: the id and the footprint stay).
 * Pure three (no DOM, no WebGL). Units: avatar heights; each piece stands with its origin at the centre of its base.
 */
type Part = { g: THREE.BufferGeometry; c: THREE.ColorRepresentation; m?: THREE.Matrix4 };
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1);
const at = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
const sph = (r: number, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt: number, rb: number, h: number, n = 10) => new THREE.CylinderGeometry(rt, rb, h, n, 1);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

function build(parts: Part[]): THREE.BufferGeometry {
  const col = new THREE.Color();
  const gs = parts.map((p, i) => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
    g.deleteAttribute('uv');
    if (p.m) g.applyMatrix4(p.m);
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    col.set(p.c);
    const k = 1 + (((i * 7919) % 13) / 13 - 0.5) * 0.08; // the hand-painted unevenness
    for (let v = 0; v < n; v++) { a[v * 3] = col.r * k; a[v * 3 + 1] = col.g * k; a[v * 3 + 2] = col.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  });
  const out = mergeGeometries(gs, false)!;
  gs.forEach((g) => g.dispose());
  parts.forEach((p) => p.g.dispose());
  return out;
}

const CREAM = '#fff1e0', PINK = '#f6c3cf', PINK2 = '#f0a9bd', YEL = '#ffe08a', LAV = '#cfc3f0', LAV2 = '#b3a5e0', MINT = '#bfe3cc', TEAL = '#8fd6cf', WOOD = '#d9b98a', WOOD2 = '#b88a58', TERRA = '#e6a07c', LEAF = '#9ccf8a', LEAF2 = '#7fbf7a', DARK = '#4a4663', NAVY = '#5b6aa8', ORANGE = '#f6b98a', SKY = '#bfe0f2';

/** Jupiter: a potted plant */
const plant = () => build([
  { g: cyl(0.2, 0.15, 0.26, 12), c: TERRA, m: at(0, 0.13, 0) }, { g: cyl(0.215, 0.215, 0.05, 12), c: '#d98d68', m: at(0, 0.27, 0) }, { g: cyl(0.17, 0.17, 0.02, 12), c: '#7a5638', m: at(0, 0.285, 0) },
  ...[0, 1, 2, 3, 4, 5].map((i): Part => { const a = (i / 6) * Math.PI * 2, r = 0.09; return { g: sph(0.13, 8, 6), c: i % 2 ? LEAF : LEAF2, m: at(Math.sin(a) * r, 0.5 + (i % 3) * 0.07, Math.cos(a) * r, 0.7, 1.5, 0.45, Math.cos(a) * 0.5, a, Math.sin(a) * -0.5) }; }),
  { g: sph(0.07, 8, 6), c: PINK2, m: at(0, 0.76, 0) }, { g: sph(0.035, 6, 5), c: YEL, m: at(0, 0.79, 0.03) },
]);
/** Mercury: a jelly lamp (a soft dome with hanging tentacles on a little base) */
const jelly = () => build([
  { g: cyl(0.2, 0.23, 0.07, 14), c: TEAL, m: at(0, 0.035, 0) }, { g: cyl(0.03, 0.04, 0.3, 8), c: '#79c4bd', m: at(0, 0.22, 0) },
  { g: sph(0.27, 14, 8), c: '#dff4ee', m: at(0, 0.63, 0, 1, 0.8, 1) }, { g: sph(0.2, 12, 7), c: '#f6e6f0', m: at(0, 0.68, 0, 1, 0.8, 1) },
  ...[0, 1, 2, 3, 4].map((i): Part => { const a = (i / 5) * Math.PI * 2; return { g: cyl(0.018, 0.012, 0.3, 6), c: i % 2 ? PINK : MINT, m: at(Math.sin(a) * 0.17, 0.42, Math.cos(a) * 0.17, 1, 1, 1, Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12) }; }),
  { g: sph(0.04, 6, 5), c: CREAM, m: at(0.1, 0.78, 0.1) },
]);
/** Saturn: a record player */
const record = () => build([
  { g: box(0.64, 0.24, 0.5), c: WOOD, m: at(0, 0.12, 0) }, { g: box(0.66, 0.03, 0.52), c: WOOD2, m: at(0, 0.255, 0) },
  { g: cyl(0.21, 0.21, 0.025, 20), c: '#3d3a52', m: at(-0.05, 0.285, 0) }, { g: cyl(0.075, 0.075, 0.03, 12), c: YEL, m: at(-0.05, 0.3, 0) }, { g: cyl(0.012, 0.012, 0.04, 6), c: CREAM, m: at(-0.05, 0.32, 0) },
  { g: cyl(0.03, 0.03, 0.05, 8), c: '#c9c3dd', m: at(0.25, 0.3, -0.16) }, { g: box(0.025, 0.02, 0.3), c: '#c9c3dd', m: at(0.19, 0.33, -0.03, 1, 1, 1, 0, 0.35, 0) }, { g: box(0.05, 0.03, 0.05), c: DARK, m: at(0.13, 0.33, 0.12) },
  { g: cyl(0.03, 0.03, 0.03, 8), c: ORANGE, m: at(0.27, 0.27, 0.19) },
]);
/** Venus: a radio */
const radio = () => build([
  { g: box(0.52, 0.34, 0.22), c: PINK, m: at(0, 0.2, 0) }, { g: box(0.54, 0.05, 0.24), c: PINK2, m: at(0, 0.03, 0) },
  { g: cyl(0.115, 0.115, 0.02, 14), c: DARK, m: at(-0.13, 0.2, 0.115, 1, 1, 1, Math.PI / 2) }, { g: cyl(0.085, 0.085, 0.022, 12), c: '#6d6a8a', m: at(-0.13, 0.2, 0.118, 1, 1, 1, Math.PI / 2) },
  { g: cyl(0.04, 0.04, 0.03, 10), c: YEL, m: at(0.17, 0.26, 0.12, 1, 1, 1, Math.PI / 2) }, { g: cyl(0.04, 0.04, 0.03, 10), c: MINT, m: at(0.17, 0.15, 0.12, 1, 1, 1, Math.PI / 2) },
  { g: box(0.16, 0.025, 0.02), c: CREAM, m: at(0.1, 0.34, 0) }, { g: cyl(0.008, 0.008, 0.36, 5), c: '#c9c3dd', m: at(0.19, 0.5, -0.04, 1, 1, 1, 0, 0, -0.45) }, { g: sph(0.02, 5, 4), c: '#c9c3dd', m: at(0.28, 0.67, -0.04) },
]);
/** Pluto: a stack of books */
const books = () => build([
  { g: box(0.5, 0.1, 0.36), c: '#8fa6dc', m: at(0, 0.05, 0, 1, 1, 1, 0, 0.05, 0) }, { g: box(0.46, 0.09, 0.33), c: PINK2, m: at(0.02, 0.145, 0, 1, 1, 1, 0, -0.18, 0) },
  { g: box(0.42, 0.085, 0.3), c: YEL, m: at(-0.01, 0.23, 0.01, 1, 1, 1, 0, 0.14, 0) }, { g: box(0.36, 0.08, 0.26), c: MINT, m: at(0.01, 0.31, 0, 1, 1, 1, 0, -0.1, 0) },
  { g: box(0.34, 0.012, 0.24), c: CREAM, m: at(0.0, 0.1, 0.01) }, { g: sph(0.07, 8, 6), c: LAV, m: at(0.02, 0.4, 0, 1, 0.9, 1) }, { g: sph(0.03, 6, 5), c: DARK, m: at(0.0, 0.43, 0.05) },
]);
/** Mars: a little movie projector on a tripod */
const projector = () => build([
  ...[0, 1, 2].map((i): Part => { const a = (i / 3) * Math.PI * 2 + 0.4; return { g: cyl(0.015, 0.022, 0.5, 6), c: WOOD2, m: at(Math.sin(a) * 0.12, 0.25, Math.cos(a) * 0.12, 1, 1, 1, Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3) }; }),
  { g: box(0.34, 0.2, 0.22), c: '#e8a39c', m: at(0, 0.58, 0) }, { g: cyl(0.075, 0.075, 0.1, 12), c: DARK, m: at(0, 0.58, 0.16, 1, 1, 1, Math.PI / 2) }, { g: cyl(0.06, 0.06, 0.02, 12), c: SKY, m: at(0, 0.58, 0.215, 1, 1, 1, Math.PI / 2) },
  { g: cyl(0.07, 0.07, 0.025, 12), c: CREAM, m: at(-0.08, 0.72, -0.02, 1, 1, 1, Math.PI / 2) }, { g: cyl(0.07, 0.07, 0.025, 12), c: CREAM, m: at(0.08, 0.72, -0.02, 1, 1, 1, Math.PI / 2) },
]);
/** Uranus: a crystal on a pedestal (the 3D data) */
const crystal = () => build([
  { g: cyl(0.2, 0.24, 0.12, 12), c: '#cfd3e8', m: at(0, 0.06, 0) }, { g: cyl(0.12, 0.17, 0.2, 12), c: '#dfe2f2', m: at(0, 0.22, 0) },
  { g: new THREE.OctahedronGeometry(0.2, 0), c: LAV2, m: at(0, 0.62, 0, 0.85, 1.5, 0.85) }, { g: new THREE.OctahedronGeometry(0.1, 0), c: SKY, m: at(0.2, 0.46, 0.05, 1, 1.4, 1) }, { g: new THREE.OctahedronGeometry(0.075, 0), c: PINK, m: at(-0.19, 0.42, -0.05, 1, 1.4, 1) },
]);
/** Neptune: a tiny arcade cabinet (the games) */
const arcade = () => build([
  { g: box(0.44, 0.86, 0.36), c: NAVY, m: at(0, 0.43, 0) }, { g: box(0.46, 0.06, 0.38), c: '#8a97d6', m: at(0, 0.89, 0) },
  { g: box(0.34, 0.26, 0.02), c: '#bfe7f4', m: at(0, 0.62, 0.185) }, { g: box(0.3, 0.2, 0.022), c: '#35406e', m: at(0, 0.62, 0.19) }, { g: sph(0.03, 6, 5), c: YEL, m: at(0.05, 0.64, 0.205) }, { g: sph(0.03, 6, 5), c: PINK, m: at(-0.06, 0.6, 0.205) },
  { g: box(0.44, 0.04, 0.2), c: '#8a97d6', m: at(0, 0.36, 0.2, 1, 1, 1, -0.25) }, { g: cyl(0.012, 0.012, 0.09, 5), c: DARK, m: at(-0.1, 0.42, 0.2) }, { g: sph(0.03, 7, 5), c: '#e0798f', m: at(-0.1, 0.47, 0.2) },
  { g: cyl(0.025, 0.025, 0.02, 8), c: YEL, m: at(0.06, 0.39, 0.21) }, { g: cyl(0.025, 0.025, 0.02, 8), c: MINT, m: at(0.14, 0.39, 0.21) },
]);
/** Jupiter's second design: a little bonsai tree in a round bowl */
const bonsai = () => build([
  { g: cyl(0.22, 0.17, 0.14, 12), c: '#7fa6c8', m: at(0, 0.07, 0) }, { g: cyl(0.2, 0.2, 0.025, 12), c: '#6b4a2e', m: at(0, 0.15, 0) },
  { g: cyl(0.03, 0.045, 0.34, 7), c: '#8a5f3a', m: at(0.02, 0.32, 0, 1, 1, 1, 0, 0, -0.12) },
  { g: sph(0.2, 10, 7), c: LEAF2, m: at(-0.02, 0.62, 0, 1.2, 0.8, 1.1) }, { g: sph(0.14, 9, 6), c: LEAF, m: at(0.16, 0.52, 0.04, 1, 0.8, 1) }, { g: sph(0.13, 9, 6), c: LEAF, m: at(-0.17, 0.5, -0.03, 1, 0.8, 1) },
  { g: sph(0.035, 6, 5), c: PINK2, m: at(0.08, 0.76, 0.1) }, { g: sph(0.03, 6, 5), c: YEL, m: at(-0.1, 0.68, 0.14) },
]);
/** Mercury's second design: a music box (a little chest with an open lid, a note-star above) */
const musicbox = () => build([
  { g: box(0.42, 0.2, 0.3), c: LAV, m: at(0, 0.1, 0) }, { g: box(0.44, 0.03, 0.32), c: LAV2, m: at(0, 0.215, 0) },
  { g: box(0.42, 0.03, 0.3), c: LAV2, m: at(0, 0.34, -0.17, 1, 1, 1, -1.1) }, { g: cyl(0.1, 0.1, 0.02, 12), c: YEL, m: at(0, 0.24, 0) }, { g: cyl(0.012, 0.012, 0.1, 5), c: CREAM, m: at(0, 0.3, 0) },
  { g: new THREE.OctahedronGeometry(0.06, 0), c: PINK, m: at(0.03, 0.55, 0.02, 1, 1.3, 1) }, { g: sph(0.025, 6, 5), c: TEAL, m: at(-0.12, 0.45, 0.05) }, { g: sph(0.02, 6, 5), c: MINT, m: at(0.14, 0.5, -0.04) },
]);
export const BUILDERS: Record<FurnitureTheme, () => THREE.BufferGeometry> = { plant, jelly, record, radio, books, projector, crystal, arcade, bonsai, musicbox };
/** the awake shape of a piece (origin at the centre of its base; the unit tests measure it) */
export const awakeGeometry = (theme: FurnitureTheme) => BUILDERS[theme]();

/** a sleeping piece: a dim round base under a soft night-blue cloth with a small tassel; the footprint and the height stay the piece's own so the room does not change when it wakes */
export function sleepGeometry(f: Pick<FurnitureDef, 'footprintR' | 'height'>): THREE.BufferGeometry {
  const r = f.footprintR * 1.1, h = f.height;
  return build([
    { g: cyl(r * 1.05, r * 1.1, 0.04, 14), c: '#6d6f93', m: at(0, 0.02, 0) },
    { g: sph(r, 14, 8), c: '#7f86b8', m: at(0, 0.04, 0, 1, (h * 0.95) / r, 1) },
    { g: sph(r * 0.78, 12, 7), c: '#8c93c4', m: at(r * 0.12, 0.04, r * 0.1, 1, (h * 0.98) / (r * 0.78), 1) },
    { g: sph(r * 0.16, 7, 5), c: '#c9cdea', m: at(0, h * 0.97, 0) },
  ]);
}

/** every piece at its spot, in its state, in ONE geometry */
export function buildFurniture(states: Record<string, FurnitureState>, layout: FurnLayout = defaultLayout(), list: readonly FurnitureDef[] = FURNITURE): THREE.BufferGeometry {
  const gs = list.map((f) => {
    const awake = states[f.id] === 'active', g = awake ? awakeGeometry(themeOf(layout, f)) : sleepGeometry(f); // the awake shapes are modelled at 1x and drawn at FURN_SCALE; a sleeping cloth is built from the def's drawn size
    const s = spotOf(f), k = awake ? FURN_SCALE : 1;
    g.applyMatrix4(new THREE.Matrix4().compose(V.set(s.x, 0, s.z), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawOf(layout, f)), S.set(k, k, k)));
    return g;
  });
  const out = mergeGeometries(gs, false)!;
  gs.forEach((g) => g.dispose());
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
export const trisOf = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
