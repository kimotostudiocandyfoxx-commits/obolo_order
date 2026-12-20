import { ensureWords, paintWord, wordFontSpec } from '@/components/frame/wordPaint';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from '@/components/meadow/look';
import { currentPlanet } from '@/lib/planet/current';
import { PLANETS } from '@/lib/planet/planets';
import { START, type TreeSpot } from '@/lib/meadow/world';
import type { ReefIslands, ReefLook } from '@/components/planet/reef/reefWorld';

/**
 * Pluto's snowy lilac book land (design/spec/planet-pluto.md, direction A "snowfall over the book-tower library", owner 12/19):
 * the same plaza and mechanics as Jupiter's meadow, dressed as a quiet snowy evening. My Library (マイ図書館) is a TOWER OF GIANT BOOKS
 * standing where My Tree stands (round windows on the spines, a round door at the bottom, a reading balcony, a crescent reading lamp
 * (unlit) at the top); the 8 oshi libraries are single-book COTTAGES standing upright (the open cover as the roof, snow on it), each
 * with a ribbon bookmark tag hanging above its round door that carries the oshi word (the shared word painter). Snow falls (flat white
 * dabs, no glow), the ground is a lilac snowfield, the sky lilac / pink (never navy), nothing moon-like (the Moon is a real place).
 *
 * Everything is procedural (vertex colours + the meadow's brush tile as colour-preserving detail): no GLB, no new draw beyond
 * tower 1 + ribbon 1 + cottages 1 + tags 1 + snow 1 (+ the snow wake). Jupiter / Mercury never call any of this (isLibrary() false).
 * The returned object has the same shape as Mercury's ReefIslands, so the plaza hooks (doors, growth, tint, tick) are shared.
 */
export const isLibrary = () => currentPlanet().world.style === 'library';

/** Pluto's 8 oshi words (the planet config's list: the tags, rooms and seat Showtime read the same one) */
export const LIBRARY_WORDS: readonly string[] = PLANETS.pluto.oshiWords ?? [];
/** the word an oshi cottage shows on its tag (the ring order, as createLibraryIslands paints them) */
export const libraryWordOf = (trees: readonly TreeSpot[], uid: number): string | null => {
  const ring = trees.filter((t) => t.kind === 'ring');
  const i = ring.findIndex((t) => t.uid === uid);
  return i < 0 ? null : ring[i].word ?? LIBRARY_WORDS[i % LIBRARY_WORDS.length];
};

const CALM = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const Q = () => new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
const QN = (k: string, d: number) => { const v = Number(Q().get(k)); return Number.isFinite(v) && Q().has(k) ? v : d; };

// ---- ground, cliff, sky ---------------------------------------------------------------------------------------------------------
const SNOW = { mid: '#e9e1f6', light: '#f7f2fb', deep: '#c9bdea' };
/** the meadow ground mesh as a lilac snowfield: snow cream in the middle, lilac toward the rim, soft drifts */
export function libraryGround(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!col) return;
  const cM = new THREE.Color(SNOW.mid), cL = new THREE.Color(SNOW.light), cD = new THREE.Color(SNOW.deep), c = new THREE.Color();
  let rMax = 1;
  for (let i = 0; i < pos.count; i++) rMax = Math.max(rMax, Math.hypot(pos.getX(i), pos.getZ(i)));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), f = Math.hypot(x, z) / rMax;
    c.copy(cL).lerp(cD, THREE.MathUtils.smoothstep(f, 0.35, 1.0));
    const n = Math.sin(x * 0.17 + 0.7) * Math.cos(z * 0.13 - 0.4) + 0.6 * Math.sin((x - z) * 0.07 + 1);
    c.lerp(cM, 0.25 + 0.2 * n);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}
/** the cliff: a snow lip, then lilac / mauve / periwinkle rock bands (the island still floats in the cloud sea) */
export function libraryCliff(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!col) return;
  const bands = [[-0.95, '#fbf7ff'], [-2.4, '#d9ccf1'], [-4.1, '#c3b2e6'], [-6.0, '#ab9bd9'], [-99, '#9a8cc6']] as const;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    c.set(bands.find(([b]) => y >= b)?.[1] ?? '#9a8cc6');
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}
/** the dusk sky of the snowfall: lilac above, pink-lilac in the middle, pale rose at the horizon (never navy; no big pale ball in it) */
export const LIBRARY_SKY = { top: '#b9a6e6', mid: '#e3b9dc', low: '#f8dfe4', fog: '#eadbef' };
export function librarySky(u: { a: { value: THREE.Color }; b: { value: THREE.Color }; c: { value: THREE.Color } }, scene: THREE.Scene) {
  u.a.value.set(LIBRARY_SKY.top);
  u.b.value.set(LIBRARY_SKY.mid);
  u.c.value.set(LIBRARY_SKY.low);
  if (scene.background instanceof THREE.Color) scene.background.set(LIBRARY_SKY.mid);
  if (scene.fog) scene.fog.color.set(LIBRARY_SKY.fog);
}

// ---- small geometry helpers -----------------------------------------------------------------------------------------------------
type G = THREE.BufferGeometry;
type RGB = string | THREE.Color;
const C = (h: string) => new THREE.Color(h);
const mix = (a: RGB, b: RGB, t: number) => new THREE.Color(a as THREE.ColorRepresentation).lerp(new THREE.Color(b as THREE.ColorRepresentation), THREE.MathUtils.clamp(t, 0, 1));
/** strip to position + normal + color, non-indexed, coloured by fn(local x, y, z) per vertex */
function paint(g: G, fn: (x: number, y: number, z: number) => RGB): G {
  if (!g.attributes.normal) g.computeVertexNormals();
  const ng = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k);
  const p = ng.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.set(fn(p.getX(i), p.getY(i), p.getZ(i)) as THREE.ColorRepresentation);
    a.set([c.r, c.g, c.b], i * 3);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return ng;
}
/** flat colour per TRIANGLE by its centre (hard bands, e.g. page edges) */
function paintTri(g: G, fn: (x: number, y: number, z: number) => RGB): G {
  if (!g.attributes.normal) g.computeVertexNormals();
  const ng = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k);
  const p = ng.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    c.set(fn(x, y, z) as THREE.ColorRepresentation);
    for (let k = 0; k < 3; k++) a.set([c.r, c.g, c.b], (i + k) * 3);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return ng;
}
const solid = (g: G, hex: string) => paint(g, () => hex);
const at = (g: G, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
  return g;
};
const box = (w: number, h: number, d: number, hex: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => at(solid(new THREE.BoxGeometry(w, h, d), hex), x, y, z, rx, ry, rz);
const ni = (g: G) => (g.index ? g.toNonIndexed() : g);
const merge = (gs: G[]) => mergeGeometries(gs.map((x) => { const n = ni(x); for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') n.deleteAttribute(k); return n; }))!;
const GILT = '#f3df9c', BRASS = '#d9b25c', WOOD = '#9c6c4e', SNOWW = '#fffafd', PLUM = '#7a5a8e';

/** a snow mound (low flattened cap) at the foot of a house */
const mound = (rx: number, ry: number, rz: number, y = 0): G =>
  paint(at(new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0, y, 0, 0, 0, 0, [rx, ry, rz]), (x, yy, z) => mix('#fbf8ff', '#e3d9f4', Math.min(1, Math.hypot(x / rx, z / rz) * 0.9)));

// ---- My Library: the tower of giant books ----------------------------------------------------------------------------------------
/** books bottom to top at stage-8 size: spine length (x), thickness (y), page width (z), side shift, yaw, spine colour */
const BOOKS: { w: number; h: number; d: number; dx: number; yaw: number; col: string }[] = [
  { w: 6.4, h: 2.0, d: 4.4, dx: 0, yaw: 0.0, col: '#b9a2e8' },
  { w: 5.8, h: 1.4, d: 4.0, dx: 0.3, yaw: -0.07, col: '#f2a7c6' },
  { w: 5.4, h: 1.25, d: 3.8, dx: -0.25, yaw: 0.09, col: '#9ec9ee' },
  { w: 5.0, h: 1.15, d: 3.5, dx: 0.25, yaw: -0.06, col: '#f6d58c' },
  { w: 4.6, h: 1.05, d: 3.2, dx: -0.2, yaw: 0.08, col: '#95d7c0' },
  { w: 4.2, h: 1.0, d: 3.0, dx: 0.3, yaw: -0.09, col: '#ee9f8e' },
  { w: 3.8, h: 0.9, d: 2.8, dx: -0.15, yaw: 0.06, col: '#cfa9ef' },
  { w: 3.4, h: 0.85, d: 2.6, dx: 0.2, yaw: -0.05, col: '#a9b7f1' },
  { w: 3.0, h: 0.75, d: 2.3, dx: -0.1, yaw: 0.07, col: '#f7b9a0' },
  { w: 2.6, h: 0.65, d: 2.1, dx: 0.1, yaw: 0.0, col: '#c4b0f0' },
];
/** the y of each book's floor and top (a tiny overlap so they sit on one another) */
const BOOK_Y: number[] = [];
BOOKS.reduce((y, b, i) => ((BOOK_Y[i] = y), y + b.h - 0.04), 0);
export const LIB_TOP = (n: number) => BOOK_Y[n - 1] + BOOKS[n - 1].h;
/** My Library's scale per stage 1..8 (stage 0 is the sprout: one book on a snow mound) */
export const LIB_STAGE_SCALE = [0, 0.62, 0.66, 0.7, 0.76, 0.82, 0.88, 0.94, 1].map((k) => k * 0.74);
/** the books standing at each stage 1..8 */
const BOOKS_AT = [0, 3, 4, 5, 6, 7, 8, 9, 10];
/** a stage-8 My Library is about this tall (the stage-up puff and the camera read it) */
export const LIB_H = 11.4;

/** one giant book lying flat, its spine toward +z: page block with striped edges, covers, spine with gilt bands and a round window */
function bookGeo(b: (typeof BOOKS)[number], window = true): G {
  const { w, h, d, col } = b;
  const cov = mix(col, '#7a5a8e', 0.18);
  const ps: G[] = [];
  // the page block: cream, hard stripes on the edges (page lines)
  ps.push(paintTri(new THREE.BoxGeometry(w - 0.1, h - 0.2, d - 0.16, 1, 8, 1), (x, y) => (Math.floor(((y + (h - 0.2) / 2) / (h - 0.2)) * 8 + 1e-3) % 2 ? '#fbf0da' : '#f0e0c4')).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, -0.06)));
  // covers (top / bottom) a touch larger than the pages
  ps.push(box(w, 0.1, d, cov.getStyle(), 0, h / 2 - 0.05, 0), box(w, 0.1, d, cov.getStyle(), 0, -h / 2 + 0.05, 0));
  // the spine (front): the book's colour, slightly rounded by a half-cylinder look: two bevel strips
  ps.push(box(w, h, 0.14, col, 0, 0, d / 2 - 0.05));
  ps.push(box(w - 0.1, h - 0.2, 0.05, mix(col, '#ffffff', 0.18).getStyle(), 0, 0, d / 2 + 0.03));
  // gilt bands
  for (const s of [-1, 1]) ps.push(box(w - 0.3, 0.07, 0.05, GILT, 0, s * h * 0.36, d / 2 + 0.06));
  // the round window: a plum ring, a pale pane, a cross bar
  if (window) {
    const r = Math.min(0.5, h * 0.3), wx = w * 0.18;
    ps.push(at(solid(new THREE.RingGeometry(r * 0.78, r * 1.12, 12), PLUM), wx, 0, d / 2 + 0.07), at(solid(new THREE.CircleGeometry(r * 0.8, 12), '#fdf1d6'), wx, 0, d / 2 + 0.065));
    ps.push(box(r * 1.6, 0.04, 0.02, PLUM, wx, 0, d / 2 + 0.085), box(0.04, r * 1.6, 0.02, PLUM, wx, 0, d / 2 + 0.085));
  }
  return merge(ps);
}
const bookAt = (i: number, window = true): G => {
  const b = BOOKS[i];
  return bookGeo(b, window).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(b.dx, BOOK_Y[i] + b.h / 2, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.yaw, 0)), new THREE.Vector3(1, 1, 1)));
};
/** the round door at the foot of the tower (an arch of wood with a pale frame, a brass hinge and knob) */
function towerDoor(): G {
  const b = BOOKS[0], zf = b.d / 2 + 0.1, w = 1.1, hh = 0.95;
  const ps: G[] = [];
  const arch = (ww: number, h0: number, hex: string, z: number, t: number) => {
    ps.push(at(solid(new THREE.BoxGeometry(ww, h0, t), hex), 0, h0 / 2 + 0.02, z));
    ps.push(at(solid(new THREE.CylinderGeometry(ww / 2, ww / 2, t, 12, 1, false, 0, Math.PI), hex), 0, h0 + 0.02, z, Math.PI / 2, Math.PI / 2, 0));
  };
  arch(w + 0.26, hh + 0.12, '#fbefd0', zf, 0.05);
  arch(w, hh, WOOD, zf + 0.04, 0.05);
  for (const y of [0.3, 0.9]) ps.push(box(0.42, 0.06, 0.03, BRASS, -0.34, y, zf + 0.085));
  ps.push(at(solid(new THREE.SphereGeometry(0.06, 5, 4), BRASS), 0.3, 0.7, zf + 0.09));
  ps.push(box(w + 0.7, 0.1, 0.55, '#f1e8fb', 0, 0.03, zf + 0.3));
  return merge(ps);
}
/** the little balcony on the front of a book: a slab, a rail and posts */
function balcony(i: number): G {
  const b = BOOKS[i], y = BOOK_Y[i] + b.h, z = b.d / 2 + 0.55, w = Math.min(3.2, b.w * 0.62);
  const ps: G[] = [box(w, 0.12, 1.1, '#f6e9d0', b.dx, y + 0.02, b.d / 2 + 0.28)];
  ps.push(box(w, 0.07, 0.07, BRASS, b.dx, y + 0.62, z + 0.0));
  for (let k = 0; k <= 6; k++) ps.push(box(0.07, 0.6, 0.07, BRASS, b.dx - w / 2 + 0.05 + (k / 6) * (w - 0.1), y + 0.32, z));
  for (const s of [-1, 1]) ps.push(box(0.07, 0.6, 0.55, BRASS, b.dx + s * (w / 2 - 0.04), y + 0.32, b.d / 2 + 0.3));
  return merge(ps);
}
/** the crescent reading lamp on the top (unlit: a pale painted glass, no glow) */
function lamp(n: number): G {
  const y = LIB_TOP(n), b = BOOKS[n - 1];
  const ps: G[] = [at(solid(new THREE.CylinderGeometry(0.07, 0.1, 0.9, 5), BRASS), b.dx, y + 0.45, 0)];
  ps.push(at(paint(new THREE.TorusGeometry(0.52, 0.17, 5, 14, Math.PI * 1.45), (x, yy) => mix('#fff4d6', '#f1deb0', 0.5 - yy * 0.6)), b.dx, y + 1.35, 0, 0, 0, Math.PI * 0.78));
  ps.push(at(solid(new THREE.OctahedronGeometry(0.1, 0), '#fff4d6'), b.dx + 0.42, y + 1.5, 0));
  return merge(ps);
}
/** a snow cap on the top book */
const topSnow = (n: number): G => {
  const b = BOOKS[n - 1];
  return at(paint(new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), () => SNOWW), b.dx, LIB_TOP(n) - 0.02, -0.1, 0, b.yaw, 0, [b.w * 0.42, 0.16, b.d * 0.4]);
};
/** ribbon bookmarks (white vertex colour: the host's member colour tints them): two hang from the top book's front, a swallow tail each */
function ribbons(n: number, withPennants: boolean): G {
  const b = BOOKS[n - 1], y = LIB_TOP(n), z = b.d / 2 + 0.1;
  const ps: G[] = [];
  const tail = (x: number, len: number, wd: number, zz: number, ry = 0) => {
    const hw = wd / 2, ny = len - wd, nn = wd * 0.55;
    // a straight strip, then a swallow tail (a V notch at the bottom); one sheet, drawn two-sided
    const pts: number[][] = [[-hw, 0], [hw, 0], [hw, -ny], [-hw, -ny], [hw, -len], [0, -len + nn], [-hw, -len]];
    const tri = [[0, 1, 2], [0, 2, 3], [3, 2, 5], [2, 4, 5], [3, 5, 6]];
    const pos = new Float32Array(tri.length * 9);
    tri.forEach((t, k) => t.forEach((v, j) => pos.set([pts[v][0], pts[v][1], 0], k * 9 + j * 3)));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length).fill(1), 3));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.1, zz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1)));
    ps.push(g);
  };
  tail(b.dx - 0.55, 1.5, 0.34, z + 0.02);
  tail(b.dx + 0.7, 1.15, 0.3, z + 0.02);
  if (withPennants) {
    // two longer streamers from the lamp's post
    tail(b.dx - 0.18, 1.6, 0.26, 0.2, 0.5);
    tail(b.dx + 0.18, 1.3, 0.24, -0.2, -0.5);
  }
  return merge(ps);
}
/** the sprout (stage 0): a snow mound with one small book, a ribbon peeking out */
function sproutGeo(): G {
  const ps: G[] = [mound(2.6, 0.7, 2.2)];
  const b = { w: 2.0, h: 0.5, d: 1.5, dx: 0, yaw: 0.3, col: '#b9a2e8' };
  ps.push(bookGeo(b, false).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, 0.55, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0.3, 0.08)), new THREE.Vector3(1, 1, 1))));
  return merge(ps);
}
/** the stage's tower: books, the door, the balcony from stage 4, the lamp from 7 (the snow mound is always under it) */
function towerAt(stage: number): { body: G; ribbon: G } {
  const n = BOOKS_AT[stage];
  const ps: G[] = [mound(4.8, 0.55, 3.9, -0.04)];
  for (let i = 0; i < n; i++) ps.push(bookAt(i, i !== 0));
  ps.push(towerDoor());
  // a few more spines poke out at the bottom as window rows read better on the first book: its own two windows beside the door
  {
    const b = BOOKS[0], zf = b.d / 2 + 0.07;
    for (const s of [-1, 1]) {
      const wx = s * 2.35;
      ps.push(at(solid(new THREE.RingGeometry(0.34, 0.5, 12), PLUM), wx, 1.0, zf), at(solid(new THREE.CircleGeometry(0.36, 12), '#fdf1d6'), wx, 1.0, zf - 0.005));
    }
  }
  if (stage >= 4) ps.push(balcony(3));
  ps.push(topSnow(n));
  if (stage >= 7) ps.push(lamp(n));
  return { body: merge(ps), ribbon: ribbons(n, stage >= 8) };
}

// ---- the 8 oshi libraries: single-book cottages --------------------------------------------------------------------------------------
const COVERS = ['#b7a4e6', '#f2a7c0', '#8fc6e8', '#f3d283', '#8fd3bd', '#e9997e', '#c9a0e8', '#a6b5ee'];
/** the cottage's footprint (local, before the plaza scale): width, wall height, depth */
const CW = 2.4, CH = 2.3, CD = 1.9, ROOF = 0.62;
const COTTAGE_S = 1.6;
export const TAG_W = 1.75, TAG_H = 0.875, TAG_Y = 1.95;
let lastDoor = { y: 0, z: 0, w: 0, h: 0 };
/** one cottage (base at y = 0, door toward +z): pages with striped edges, the cover as the front wall and the open covers as a roof */
export function cottageGeo(i: number): G {
  const cov = COVERS[i % COVERS.length], dark = mix(cov, PLUM, 0.28).getStyle(), light = mix(cov, '#ffffff', 0.3).getStyle();
  const ps: G[] = [];
  // the page block (the walls): cream, hard page-line stripes on every side
  ps.push(paintTri(new THREE.BoxGeometry(CW, CH, CD, 1, 20, 1), (x, y) => (Math.floor((y + CH / 2) / 0.115 + 1e-3) % 2 ? '#fbf0da' : '#efdfc3')).applyMatrix4(new THREE.Matrix4().makeTranslation(0, CH / 2, 0)));
  // the front cover: a house-shaped board (a rectangle with a gable) in the binding colour, a gilt frame, corner pieces
  {
    const hw = CW / 2 + 0.05, ridge = CH + (CW / 2) * Math.tan(ROOF) + 0.06;
    const poly = [[-hw, 0], [hw, 0], [hw, CH], [0, ridge], [-hw, CH]] as const;
    const face = (z: number, hex: string, flipw: boolean) => {
      const g = new THREE.BufferGeometry();
      const tri = [[0, 1, 2], [0, 2, 4], [2, 3, 4]];
      const p: number[] = [];
      for (const t of tri) for (const k of flipw ? [t[0], t[2], t[1]] : t) p.push(poly[k][0], poly[k][1], z);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
      g.computeVertexNormals();
      return solid(g, hex);
    };
    ps.push(face(CD / 2 + 0.06, cov, false), face(-CD / 2 - 0.06, '#f4e9d2', true));
    // gilt inner frame: an inset outline of the gable board
    const ins = 0.16, fz = CD / 2 + 0.075;
    ps.push(box(CW - 0.2, 0.05, 0.03, GILT, 0, ins, fz), box(0.05, CH - ins - 0.1, 0.03, GILT, -hw + ins + 0.02, CH / 2 + 0.03, fz), box(0.05, CH - ins - 0.1, 0.03, GILT, hw - ins - 0.02, CH / 2 + 0.03, fz));
    ps.push(box(0.5, 0.05, 0.03, GILT, -0.5, CH - 0.18, fz), box(0.5, 0.05, 0.03, GILT, 0.5, CH - 0.18, fz));
    for (const s of [-1, 1]) ps.push(box(0.2, 0.2, 0.1, BRASS, s * (hw - 0.06), 0.12, CD / 2 + 0.06));
  }
  // the round-topped door (wood, a pale frame, a brass knob) and a step
  {
    const dw = 0.74, dh = 0.82, zf = CD / 2 + 0.1;
    const arch = (ww: number, h0: number, hex: string, z: number) => {
      ps.push(at(solid(new THREE.BoxGeometry(ww, h0, 0.04), hex), 0, h0 / 2 + 0.04, z));
      ps.push(at(solid(new THREE.CylinderGeometry(ww / 2, ww / 2, 0.04, 10, 1, false, 0, Math.PI), hex), 0, h0 + 0.04, z, Math.PI / 2, Math.PI / 2, 0));
    };
    arch(dw + 0.16, dh + 0.06, '#fbefd0', zf);
    arch(dw, dh, WOOD, zf + 0.035);
    ps.push(at(solid(new THREE.SphereGeometry(0.045, 5, 4), BRASS), 0.22, 0.58, zf + 0.09), box(0.34, 0.05, 0.03, BRASS, -0.24, 0.3, zf + 0.075));
    ps.push(box(dw + 0.55, 0.09, 0.4, '#f1e8fb', 0, 0.045, zf + 0.22));
    lastDoor = { y: 0.04 + (dh + dw / 2) / 2, z: zf + 0.06, w: dw + 0.16, h: dh + dw / 2 + 0.1 };
  }
  // a porthole on each side (variant: round / square-ish by index)
  for (const s of [-1, 1]) {
    const px = s * (CW / 2 + 0.02), ry = s * Math.PI / 2;
    ps.push(at(solid(new THREE.RingGeometry(0.2, 0.31, 10), PLUM), px, CH * 0.58, 0, 0, ry), at(solid(new THREE.CircleGeometry(0.22, 10), '#fdf1d6'), px - s * 0.005, CH * 0.58, 0, 0, ry));
  }
  // the roof: the open covers as two boards (the binding colour), their upper part under snow, a ridge cap
  {
    const L = (CW / 2 + 0.28) / Math.cos(ROOF), rd = CD + 0.34;
    for (const s of [-1, 1]) {
      const cx = s * (CW / 4 + 0.07), cy = CH + (CW / 4) * Math.tan(ROOF) + 0.03;
      ps.push(box(L, 0.13, rd, cov, cx, cy, 0, 0, 0, -s * ROOF));
      ps.push(box(L, 0.05, rd, dark, cx, cy - 0.09, 0, 0, 0, -s * ROOF));
      // snow: from the ridge down ~70 % of the board, a bit wider than it
      const snowL = L * 0.72;
      const d = (L - snowL) / 2;
      ps.push(at(paint(new THREE.SphereGeometry(1, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2), () => SNOWW), cx - s * Math.cos(ROOF) * d, cy + Math.sin(ROOF) * d + 0.07, 0, 0, 0, -s * ROOF, [snowL / 2, 0.13, rd / 2 + 0.03]));
    }
    ps.push(box(0.2, 0.16, CD + 0.4, light, 0, CH + (CW / 2) * Math.tan(ROOF) + 0.09, 0));
  }
  const g = merge(ps);
  return g;
}
const TAG_W_PX = 512, TAG_H_PX = 256;
function drawTags(g: CanvasRenderingContext2D, words: string[]) {
  g.clearRect(0, 0, TAG_W_PX * 4, TAG_H_PX * 2);
  words.forEach((w, i) => {
    const x0 = (i % 4) * TAG_W_PX, y0 = Math.floor(i / 4) * TAG_H_PX;
    g.save();
    g.translate(x0, y0);
    const cov = COVERS[i % COVERS.length];
    // a wide ribbon tag with a swallow-tail notch at the bottom: cream paper, a coloured top band, a thin plum edge
    const tag = new Path2D();
    tag.moveTo(20, 20);
    tag.lineTo(TAG_W_PX - 20, 20);
    tag.lineTo(TAG_W_PX - 20, TAG_H_PX - 14);
    tag.lineTo(TAG_W_PX / 2, TAG_H_PX - 58);
    tag.lineTo(20, TAG_H_PX - 14);
    tag.closePath();
    g.save();
    g.clip(tag);
    g.fillStyle = '#fff6e2';
    g.fillRect(0, 0, TAG_W_PX, TAG_H_PX);
    g.fillStyle = cov;
    g.fillRect(0, 0, TAG_W_PX, 40);
    g.globalAlpha = 0.1;
    g.fillStyle = '#8a6a44';
    for (let y = 46; y < TAG_H_PX; y += 5) g.fillRect(0, y, TAG_W_PX, 1);
    g.globalAlpha = 1;
    g.restore();
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(122,90,142,0.75)';
    g.lineJoin = 'round';
    g.stroke(tag);
    // two brass pins at the top
    for (const px of [58, TAG_W_PX - 58]) {
      g.fillStyle = '#d9b25c';
      g.beginPath();
      g.arc(px, 20, 9, 0, Math.PI * 2);
      g.fill();
    }
    let fs = Math.min(110, Math.floor((TAG_W_PX - 90) / Math.max(2.2, w.length * 0.95)));
    g.font = wordFontSpec(fs);
    while (g.measureText(w).width > TAG_W_PX - 90 && fs > 36) g.font = wordFontSpec((fs -= 4));
    g.save();
    g.translate(TAG_W_PX / 2, 106);
    paintWord(g, [w], fs, () => 6, { ink: '#4a3566', seed: w.length * 11 + fs });
    g.restore();
    g.restore();
  });
}

// ---- snowfall -----------------------------------------------------------------------------------------------------------------------
const FLAKES = 460;
/** falling snow: flat white dabs (one instanced draw, positions computed in the vertex shader round the player; no glow) */
function snowfall(keep: <T extends { dispose(): void }>(x: T) => T, uTime: { value: number }, uFocus: { value: THREE.Vector3 }) {
  const geo = keep(new THREE.InstancedBufferGeometry());
  const base = new THREE.PlaneGeometry(1, 1);
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  const seed = new Float32Array(FLAKES * 4);
  let s = 12345;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < FLAKES; i++) seed.set([rnd(), rnd(), rnd(), 0.5 + rnd()], i * 4);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = FLAKES;
  const mat = keep(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uTime, uFocus, uMove: { value: CALM ? 0 : 1 } },
    vertexShader: `
      attribute vec4 aSeed; uniform float uTime; uniform vec3 uFocus; uniform float uMove; varying vec2 vUv; varying float vA;
      void main(){
        vUv = uv;
        vec3 box = vec3(54.0, 26.0, 46.0);
        float fall = uTime * uMove * (1.6 + aSeed.w * 1.1);
        vec3 p;
        p.x = mod(aSeed.x * box.x + sin(uTime * uMove * 0.6 + aSeed.z * 12.0) * 0.8 - uFocus.x + box.x * 0.5, box.x) - box.x * 0.5 + uFocus.x;
        p.y = mod(aSeed.y * box.y - fall, box.y) - 0.5;
        p.z = mod(aSeed.z * box.z - uFocus.z + box.z * 0.5, box.z) - box.z * 0.5 + uFocus.z - 6.0;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float sz = 0.075 + 0.06 * aSeed.w;
        mv.xy += position.xy * sz;
        vA = smoothstep(0.0, 2.0, p.y + 0.5) * (0.7 + 0.3 * aSeed.w) * smoothstep(7.0, 16.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 vUv; varying float vA;
      void main(){
        float d = length(vUv - 0.5);
        float a = 1.0 - smoothstep(0.40, 0.48, d);
        if (a < 0.02) discard;
        gl_FragColor = vec4(1.0, 0.985, 1.0, a * vA * 0.95);
      }`,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

// ---- the plaza dressing ----------------------------------------------------------------------------------------------------------------
type Keep = <T extends { dispose(): void }>(x: T) => T;
type LoadGlb = (url: string) => Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null>;

/** Builds My Library + the 8 oshi libraries on the meadow's tree spots (home + ring); returns Mercury's ReefIslands shape (see the head note) */
export function createLibraryIslands(keep: Keep, trees: TreeSpot[], _loadGlb: LoadGlb, look: ReefLook = {}): ReefIslands {
  const group = new THREE.Group();
  group.name = 'library';
  const home = trees.find((t) => t.kind === 'home');
  const ring = trees.filter((t) => t.kind === 'ring');
  const S = QN('cottagescale', COTTAGE_S);
  const vc = keep(toon({ vertexColors: true }, 'libvc'));
  look.paint?.(vc, 1.6, 'libvc', 0.22);
  // each cottage faces the plaza's start (where the player comes from)
  const yawOf = (t: TreeSpot) => Math.atan2(START.x - t.x, START.z - t.z);
  const place = (t: TreeSpot) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, 0, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawOf(t), 0)), new THREE.Vector3(S, S, S));
  const doors: ReefIslands['doors'] = [];
  const parts: G[] = [];
  ring.forEach((t, i) => {
    const m = place(t);
    parts.push(cottageGeo(i).applyMatrix4(m));
    // snow heaped round its foot (set a little forward of the middle so the step stays on it)
    parts.push(mound(CW * 0.95, 0.34, CD * 0.95, -0.03).applyMatrix4(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.12))));
    const dp = new THREE.Vector3(0, lastDoor.y, lastDoor.z).applyMatrix4(m);
    doors.push({ uid: t.uid, x: dp.x, y: dp.y, z: dp.z, w: lastDoor.w * S, h: lastDoor.h * S });
  });
  if (ring.length) {
    const lm = new THREE.Mesh(merge(parts), vc);
    lm.frustumCulled = false;
    group.add(lm);
  }
  // the tags: one atlas, one draw; a gentle sway of the free bottom corners
  const words = ring.map((t, i) => t.word ?? LIBRARY_WORDS[i % LIBRARY_WORDS.length]);
  const uTime = { value: 0 };
  if (ring.length) {
    const cv = document.createElement('canvas');
    cv.width = TAG_W_PX * 4;
    cv.height = TAG_H_PX * 2;
    const g2 = cv.getContext('2d')!;
    drawTags(g2, words);
    const atlas = keep(new THREE.CanvasTexture(cv));
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = 4;
    // the exact glyphs of the chosen face are in before the words are drawn for good: repaint when they have arrived
    void ensureWords(words).then(() => {
      drawTags(g2, words);
      atlas.needsUpdate = true;
    });
    const tg: G[] = ring.map((t, i) => {
      const g = new THREE.PlaneGeometry(TAG_W, TAG_H, 6, 3);
      const uv = g.attributes.uv, p = g.attributes.position;
      const cx = (i % 4) / 4, cy = 1 - Math.floor(i / 4) / 2;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy - 0.5 + uv.getY(k) / 2);
      const wgt = new Float32Array(p.count);
      for (let k = 0; k < p.count; k++) wgt[k] = 0.5 - p.getY(k) / TAG_H;
      g.setAttribute('aFlut', new THREE.BufferAttribute(wgt, 1));
      g.setAttribute('aCellU', new THREE.BufferAttribute(new Float32Array(p.count).fill(cx), 1));
      g.computeVertexNormals();
      g.applyMatrix4(place(t).multiply(new THREE.Matrix4().makeTranslation(0, TAG_Y, CD / 2 + 0.14)));
      return g;
    });
    const sm = keep(toon({ map: atlas, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }, 'libtag'));
    const inner = sm.onBeforeCompile;
    sm.onBeforeCompile = (sh, rr) => {
      sh.uniforms.uTime = uTime;
      sh.uniforms.uFlut = { value: CALM ? 0 : 1 };
      sh.vertexShader = 'attribute float aFlut;\nattribute float aCellU;\nvarying float vCellU;\nuniform float uTime;\nuniform float uFlut;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCellU = aCellU;\ntransformed += uFlut * normal * aFlut * aFlut * 0.07 * sin(uTime * 1.9 + position.x * 1.7 + position.z * 1.1);',
      );
      // seen from behind, the tag shows its word the right way round (mirrored within its own atlas cell), never backwards
      sh.fragmentShader = 'varying float vCellU;\n' + sh.fragmentShader.replace(
        '#include <map_fragment>',
        '#ifdef USE_MAP\n  vec2 tagUv = vMapUv;\n  if (!gl_FrontFacing) tagUv.x = 2.0 * vCellU + 0.25 - tagUv.x;\n  diffuseColor *= texture2D(map, tagUv);\n#endif',
      );
      inner?.call(sm, sh, rr);
    };
    const k0 = sm.customProgramCacheKey.bind(sm);
    sm.customProgramCacheKey = () => k0() + 'libflut';
    const tags = new THREE.Mesh(keep(mergeGeometries(tg)!), sm);
    tags.frustumCulled = false;
    group.add(tags);
  }
  // My Library: the tower per stage (books, door, balcony, lamp) + the ribbons (the member's colour); the sprout at stage 0
  const homeGrp = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.BufferGeometry(), vc);
  tower.frustumCulled = false;
  const ribbonMat = keep(toon({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color('#c9b3f0') }, 'libribbon'));
  const ribbon = new THREE.Mesh(new THREE.BufferGeometry(), ribbonMat);
  ribbon.frustumCulled = false;
  const sprout = home ? new THREE.Mesh(keep(sproutGeo()), vc) : null;
  let stageNow = 8;
  const built = new Map<number, { body: G; ribbon: G }>();
  if (home) {
    homeGrp.position.set(home.x, 0, home.z);
    homeGrp.add(tower, ribbon);
    if (sprout) (sprout.frustumCulled = false), homeGrp.add(sprout);
    group.add(homeGrp);
  }
  const setHomeTint = (hex: string | null) => ribbonMat.color.set(hex ?? '#c9b3f0');
  setHomeTint(look.homeTint ?? null);
  const setHomeStage = (s0: number) => {
    const s = Math.max(0, Math.min(8, Math.round(s0)));
    stageNow = s;
    homeGrp.scale.setScalar(s === 0 ? 1 : LIB_STAGE_SCALE[s]);
    if (sprout) sprout.visible = s === 0;
    tower.visible = ribbon.visible = s > 0;
    if (s > 0) {
      let b = built.get(s);
      if (!b) built.set(s, (b = towerAt(s)));
      tower.geometry = b.body;
      ribbon.geometry = b.ribbon;
    }
    return s === 0 ? 1.2 : LIB_H * LIB_STAGE_SCALE[s];
  };
  // snowfall round the player
  const focus = { value: new THREE.Vector3() };
  const snow = snowfall(keep, uTime, focus);
  group.add(snow);
  const update = (fx: number, fz: number) => focus.value.set(fx, 0, fz);
  const homeTris = () => (tower.geometry.attributes.position?.count ?? 0) / 3;
  return {
    group,
    setHomeTint,
    update,
    doors,
    foam: null,
    setHomeStage,
    homeStage: () => stageNow,
    homeGrowthTris: homeTris,
    tick(dt) {
      uTime.value += dt;
    },
    dispose() {
      for (const b of built.values()) (b.body.dispose(), b.ribbon.dispose());
    },
  };
}
