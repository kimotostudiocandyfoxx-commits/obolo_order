import { ensureWords, paintWord, wordFontSpec } from '@/components/frame/wordPaint';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex, toon } from '@/components/meadow/look';
import { currentPlanet } from '@/lib/planet/current';
import { PLANETS } from '@/lib/planet/planets';
import { START, type TreeSpot } from '@/lib/meadow/world';
import type { ReefIslands, ReefLook } from '@/components/planet/reef/reefWorld';

/**
 * Venus's Cloud Terrace Radio Town (design/spec/planet-venus.md §1-2, owner 12/19: world A, home variant a, names マイドーム / 推しドーム):
 * the Jupiter plaza with the same layout and mechanics, dressed as an apricot cloud terrace at sunset. My Dome (the tube radio with a dome
 * top) stands where My Tree stands and grows by adding parts (8 stages); the 8 oshi domes stand on the ring: each a different
 * transistor-radio cottage (box, round on a stand, tall, cube, pocket, arch, wedge, stepped) on a small cloud islet, with a round rose-wood
 * door with a little dial knob (all 8 enterable), a telescopic antenna and a canvas pennant with the oshi word (the shared word painter).
 * Everything is procedural vertex-colour geometry (no GLB), painted in matte gouache with the meadow's brush tile as colour-preserving
 * detail and a warm-brown painted rim ink; no glow, no blinking, no drawn faces. Same interface as the reef (ReefIslands), so the plaza
 * canvas treats both alike. Draws: cottages + islets + antennas 1, pennants 1, My Dome 1 (+ its cap 1, + the sprout).
 * Jupiter and Mercury never call any of this (isDome() is false), so their plazas are unchanged.
 */
export const isDome = () => currentPlanet().world.style === 'dome';
/** the 8 placeholder words (planet config: the pennants, rooms and seat Showtime read the same list) */
export const DOME_WORDS: readonly string[] = PLANETS.venus.oshiWords ?? [];

/** the sunset sky of the cloud terrace (the plaza canvas reads it in place of the meadow's blue-lavender-peach) */
export const DOME_SKY = { top: '#f0b3a6', mid: '#f8cdb2', low: '#fde6cf', fog: '#f9dcc8', sea: '#fbe3d3', sun: '#fff6ee', hemiSky: '#fff2e8', hemiGround: '#f4cdb4' };

const CALM = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const Q = () => new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
const QN = (k: string, d: number) => { const v = Number(Q().get(k)); return Number.isFinite(v) && Q().has(k) ? v : d; };

// ---- ground and cliff recolour -----------------------------------------------------------------------------------------------------
const GROUND = { mid: '#fff3e6', terrace: '#fce3cf', rim: '#f6c9aa', patch: '#fffaf3' };
/** the meadow ground mesh as cloud terraces: cream in the middle, soft concentric terrace steps of apricot toward the rim, large soft patches */
export function domeGround(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!col) return;
  const cM = new THREE.Color(GROUND.mid), cT = new THREE.Color(GROUND.terrace), cR = new THREE.Color(GROUND.rim), cP = new THREE.Color(GROUND.patch), c = new THREE.Color();
  let rMax = 1;
  for (let i = 0; i < pos.count; i++) rMax = Math.max(rMax, Math.hypot(pos.getX(i), pos.getZ(i)));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), f = Math.hypot(x, z) / rMax;
    // soft terrace steps: three rings, each a little deeper than the one inside
    c.copy(cM).lerp(cT, THREE.MathUtils.smoothstep(f, 0.34, 0.4) * 0.7 + THREE.MathUtils.smoothstep(f, 0.62, 0.68) * 0.5);
    c.lerp(cR, THREE.MathUtils.smoothstep(f, 0.8, 1.0) * 0.85);
    const n = Math.sin(x * 0.13 + 0.7) * Math.cos(z * 0.11 - 0.4) + 0.6 * Math.sin((x - z) * 0.06 + 1);
    c.lerp(cP, Math.max(0, 0.18 * n));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}
/** the cliff: a cream cloud lip, then peach / rose cloud bands (the terrace still floats in the cloud sea) */
export function domeCliff(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!col) return;
  const bands = [[-0.95, '#fff1e2'], [-2.4, '#f9d9bf'], [-4.1, '#f2bf9f'], [-6.0, '#e8a58a'], [-99, '#d98f7d']] as const;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    c.set(bands.find(([b]) => y >= b)?.[1] ?? '#d98f7d');
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

/** the ground's brush tile (replaces the meadow's green grass strokes, which would turn the cream ground olive): near-white with short soft
 *  cream / apricot / white dabs like painted cloud tops, seamless, multiplied by the ground colour */
export function domeGroundTex() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    let seed = 12;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 120; i++) {
      const x = r() * 256, y = r() * 256, l = 16 + r() * 30, a = -0.15 + (r() - 0.5) * 0.4, w = 4 + r() * 6, k = r();
      const col = k < 0.4 ? 'rgba(255,238,220,0.55)' : k < 0.75 ? 'rgba(250,214,188,0.32)' : 'rgba(255,255,255,0.6)';
      for (const ox of [-256, 0, 256])
        for (const oy of [-256, 0, 256]) {
          g.save();
          g.translate(x + ox, y + oy);
          g.rotate(a);
          g.strokeStyle = col;
          g.lineWidth = w;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(-l / 2, 0);
          g.quadraticCurveTo(0, -w, l / 2, 0);
          g.stroke();
          g.restore();
        }
    }
  }, true, true);
}

/** the path: the meadow's wavy band in soft rose-cream (a dusty-pink walkway on the cloud tops) */
export function domePathTex() {
  return canvasTex(64, 256, (g) => {
    let seed = 3;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#f9d2c1';
    g.beginPath();
    for (let y = -16; y <= 272; y += 2) g.lineTo(32 - (23 + Math.sin((y / 256) * Math.PI * 4) * 2.5 + Math.sin((y / 256) * Math.PI * 10) * 1.2), y);
    for (let y = 272; y >= -16; y -= 2) g.lineTo(32 + (23 + Math.sin((y / 256) * Math.PI * 6 + 1) * 2.5 + Math.sin((y / 256) * Math.PI * 8) * 1.2), y);
    g.closePath();
    g.filter = 'blur(3px)';
    g.fill();
    g.filter = 'none';
    g.fillStyle = 'rgba(238,184,164,0.5)';
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      g.ellipse(14 + r() * 36, r() * 256, 2.5, 1.6, 0, 0, Math.PI * 2);
      g.fill();
    }
  }, true, true);
}

// ---- small geometry helpers --------------------------------------------------------------------------------------------------------
type G = THREE.BufferGeometry;
type RGB = string | THREE.Color;
const C = (h: string) => new THREE.Color(h);
const mix = (a: RGB, b: RGB, t: number) => new THREE.Color(a as THREE.ColorRepresentation).lerp(new THREE.Color(b as THREE.ColorRepresentation), THREE.MathUtils.clamp(t, 0, 1));
const hash = (x: number, y: number, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
const prep = (g: G): G => {
  if (!g.attributes.normal) g.computeVertexNormals();
  const ng = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k);
  return ng;
};
/** strip to position + normal + color, non-indexed (so every part merges), painted per vertex by fn(x, y, z) */
function paint(g: G, fn: (x: number, y: number, z: number) => RGB): G {
  const ng = prep(g);
  const p = ng.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.set(fn(p.getX(i), p.getY(i), p.getZ(i)) as THREE.ColorRepresentation);
    a.set([c.r, c.g, c.b], i * 3);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return ng;
}
/** flat colour per triangle (stripes, ticks, sunburst segments): fn gets the triangle's centre */
function paintTri(g: G, fn: (x: number, y: number, z: number) => RGB): G {
  const ng = prep(g);
  const p = ng.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    c.set(fn(cx, cy, cz) as THREE.ColorRepresentation);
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
const merge = (parts: G[]) => mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)))!;

// ---- the radio kit: bodies, dial, grille, knobs, antenna, door ------------------------------------------------------------------------
/** a rounded-rectangle outline, centred at (0, 0) */
const roundRect = (w: number, h: number, r: number) => {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
};
/** a soft bevelled slab: the outline extruded along z (front at +z), bottom at y = 0, centred on x and z */
function slab(shape: THREE.Shape, depth: number, bevel = 0.1, y0 = 0): G {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, depth - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 3 });
  g.translate(0, y0, -(depth - bevel * 2) / 2);
  return g;
}
/** a rounded box w x h x d with its base at y0, centred on x, z */
const rbox = (w: number, h: number, d: number, y0 = 0, r = 0.28, bevel = 0.1): G => {
  const g = slab(roundRect(w - bevel * 2, h - bevel * 2, Math.min(r, (Math.min(w, h) - bevel * 2) / 2 - 0.01)), d, bevel, 0);
  g.translate(0, y0 + h / 2, 0);
  return g;
};
/** the shared paint of a radio body: a base colour, a lighter crown, a soft shade at the foot and a little brush speckle */
const bodyPaint = (base: string, light: string, h: number, y0 = 0) => (x: number, y: number, z: number) => mix(mix(base, light, smooth(y0 + h * 0.55, y0 + h, y) * 0.55), '#cf8f7a', (1 - smooth(y0, y0 + h * 0.3, y)) * 0.28).lerp(C('#fff6ea'), hash(Math.floor(x * 7), Math.floor(y * 7), Math.floor(z * 7)) > 0.93 ? 0.18 : 0);

/** the round dial window on the front (z = zf): brass bezel, cream face with tick marks round the rim, a small red pointer */
function dialKit(cx: number, cy: number, zf: number, r: number, pointer = 0.7): G[] {
  const face = at(solid(new THREE.CircleGeometry(r * 0.92, 14), '#fff3dc'), cx, cy, zf + 0.012);
  const bezel = at(paintTri(new THREE.RingGeometry(r * 0.92, r * 1.08, 14, 1), (x, y) => (Math.atan2(y, x) > -2 ? '#d8a058' : '#c58a45')), cx, cy, zf + 0.018);
  const ticks = at(paintTri(new THREE.RingGeometry(r * 0.66, r * 0.86, 24, 1), (x, y) => (Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 12) % 2 ? '#fff3dc' : '#a8654f')), cx, cy, zf + 0.02);
  const hub = at(solid(new THREE.CircleGeometry(r * 0.12, 6), '#8f4d3f'), cx, cy, zf + 0.03);
  const needle = at(solid(new THREE.BoxGeometry(r * 0.09, r * 0.6, 0.02), '#d94a3d'), cx + Math.sin(pointer) * r * 0.28, cy + Math.cos(pointer) * r * 0.28, zf + 0.028, 0, 0, -pointer);
  return [face, bezel, ticks, hub, needle];
}
/** radio-wave arcs on top of a dial (two arcs, small, flat paint) */
function waveArcs(cx: number, cy: number, zf: number, r: number): G[] {
  return [1, 2].map((k) => at(solid(new THREE.RingGeometry(r * (0.34 + 0.3 * k), r * (0.34 + 0.3 * k) + r * 0.09, 10, 1, Math.PI * 0.2, Math.PI * 0.6), '#c97a5e'), cx, cy, zf + 0.02));
}
/** the speaker cloth: dark slots on a lighter cloth plate (x centre, y centre, width, height) */
function grilleKit(cx: number, cy: number, zf: number, w: number, h: number, cloth = '#e9c29c', slot = '#8a5440'): G[] {
  const parts: G[] = [at(solid(new THREE.BoxGeometry(w, h, 0.05), cloth), cx, cy, zf + 0.015)];
  const rows = Math.max(3, Math.round(h / 0.16));
  for (let i = 0; i < rows; i++) parts.push(at(solid(new THREE.BoxGeometry(w * 0.84, h / rows * 0.42, 0.03), slot), cx, cy - h / 2 + ((i + 0.5) / rows) * h, zf + 0.045));
  return parts;
}
const knob = (x: number, y: number, zf: number, r = 0.11) => [
  at(solid(new THREE.CylinderGeometry(r, r * 1.08, 0.12, 6).rotateX(Math.PI / 2), '#e9c9a0'), x, y, zf + 0.05),
  at(solid(new THREE.BoxGeometry(r * 0.2, r * 1.2, 0.02), '#8a5440'), x, y, zf + 0.115),
];
/** the telescopic antenna (three segments tapering, a ball tip) leaning a little; returns the tip */
function antennaKit(x: number, y: number, z: number, len: number, lean = 0.2, col = '#e9d8c4'): { parts: G[]; tip: THREE.Vector3 } {
  const parts: G[] = [];
  const dir = new THREE.Vector3(Math.sin(lean), Math.cos(lean), 0);
  let p = new THREE.Vector3(x, y, z);
  [[0.06, 0.045, 0.42], [0.045, 0.034, 0.33], [0.034, 0.024, 0.25]].forEach(([r0, r1, f]) => {
    const l = len * f, mid = p.clone().addScaledVector(dir, l / 2);
    parts.push(at(solid(new THREE.CylinderGeometry(r1, r0, l, 5, 1, true), col), mid.x, mid.y, mid.z, 0, 0, -lean));
    parts.push(at(solid(new THREE.CylinderGeometry(r0 * 1.35, r0 * 1.35, 0.05, 4), '#c58a45'), p.x, p.y, p.z, 0, 0, -lean));
    p = p.clone().addScaledVector(dir, l);
  });
  parts.push(at(solid(new THREE.SphereGeometry(0.075, 5, 3), '#e8584c'), p.x, p.y, p.z));
  return { parts, tip: p };
}
/**
 * the round-topped rose-wood door (planks, hinge straps) with a cream arch frame, an ink arch behind it, a shadowed recess, a stone step
 * and a little dial knob (a brass disc with ticks); facing +z, bottom at y0 on z = zf
 */
function doorKit(zf: number, y0: number, w: number, h: number, cx = 0): G[] {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, 0);
  sh.lineTo(w / 2, 0);
  sh.lineTo(w / 2, h - w / 2);
  sh.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  sh.lineTo(-w / 2, 0);
  const door = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false, curveSegments: 4 });
  const frame = new THREE.TorusGeometry(w / 2 + 0.035, 0.05, 4, 8, Math.PI);
  const inkArch = new THREE.TorusGeometry(w / 2 + 0.04, 0.075, 3, 8, Math.PI);
  const rec = new THREE.Shape();
  const rw = w + 0.08, rh = h + 0.04;
  rec.moveTo(-rw / 2, 0);
  rec.lineTo(rw / 2, 0);
  rec.lineTo(rw / 2, rh - rw / 2);
  rec.absarc(0, rh - rw / 2, rw / 2, 0, Math.PI, false);
  rec.lineTo(-rw / 2, 0);
  const recess = new THREE.ShapeGeometry(rec, 4);
  const parts = [
    at(paint(door, (x, y) => (Math.abs(((x / w + 0.5) * 3) % 1 - 0.5) > 0.44 ? '#8a4a40' : Math.abs(y - h * 0.3) < 0.02 || Math.abs(y - h * 0.72) < 0.02 ? '#7a4338' : mix('#cc7e72', '#b96b60', hash(x * 9, y * 3)))), cx, y0, zf - 0.01),
    at(solid(inkArch, '#5d3b26'), cx, y0 + h - w / 2, zf + 0.012),
    at(solid(recess, '#4b2f1e'), cx, y0 - 0.005, zf - 0.012),
    at(solid(new THREE.BoxGeometry(w * 0.4, 0.028, 0.02), '#4a3a34'), cx - w * 0.27, y0 + h * 0.3, zf + 0.065),
    at(solid(new THREE.BoxGeometry(w * 0.4, 0.028, 0.02), '#4a3a34'), cx - w * 0.27, y0 + h * 0.72, zf + 0.065),
    at(solid(frame, '#f4e6cf'), cx, y0 + h - w / 2, zf + 0.02),
    // the dial knob: a brass disc with a ring of ticks and a tiny pointer
    at(solid(new THREE.CylinderGeometry(w * 0.1, w * 0.1, 0.05, 8).rotateX(Math.PI / 2), '#e0b060'), cx + w * 0.26, y0 + h * 0.46, zf + 0.085),
    at(paintTri(new THREE.RingGeometry(w * 0.062, w * 0.092, 8, 1), (x, y) => (Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 6) % 2 ? '#e0b060' : '#8a5440')), cx + w * 0.26, y0 + h * 0.46, zf + 0.112),
    at(paint(new THREE.CylinderGeometry(w * 0.78, w * 0.85, 0.08, 5, 1, false, 0, Math.PI), (x, y, z) => mix('#f6e9d2', '#e2d0b0', hash(x * 7, z * 7))), cx, y0 + 0.04, zf + 0.02, 0, -Math.PI / 2),
  ];
  return parts;
}

// ---- the 8 oshi cottages ------------------------------------------------------------------------------------------------------------
export type RadioKind = 'box' | 'round' | 'tall' | 'cube' | 'pocket' | 'arch' | 'wedge' | 'step';
export const DOME_RADIOS: RadioKind[] = ['box', 'round', 'tall', 'cube', 'pocket', 'arch', 'wedge', 'step'];
/** body colour, lighter crown, trim: one pastel per cottage, all different (the pennant takes the same colour) */
export const DOME_COLORS: [string, string, string][] = [
  ['#f19a86', '#f9c4b3', '#fff1e4'], ['#f6cf7a', '#fbe6a8', '#fff6e2'], ['#9fd6c4', '#c6ebdd', '#fdf5e8'], ['#9cc3ee', '#c5dcf6', '#fdf5e8'],
  ['#c7aee8', '#e0d1f4', '#fdf5e8'], ['#f4a9bf', '#f9cbd8', '#fff1e4'], ['#f2b58a', '#f8d3b6', '#fff3e0'], ['#d9c9a4', '#ece0c4', '#fff6e2'],
];
/** the door spot of the last cottage built (local: centre height, front z, width, height) */
let lastDoor = { y: 0.6, z: 0.8, w: 0.74, h: 1.15 };
/** the antenna tip of the last cottage built (the pennant hangs there) */
let lastTip = new THREE.Vector3(0, 3, 0);
const DOOR_W = 0.74;

/** one oshi cottage, base at y = 0, front +z, about 3 wide and 2-3.2 tall without the antenna; <= ~900 triangles with its door and antenna */
export function radioGeo(kind: RadioKind, colors: [string, string, string]): G {
  const [base, light, trim] = colors;
  const parts: G[] = [];
  let zf = 0.75, top = 2, xr = 1.3;
  const body = (g: G, h: number, y0 = 0) => parts.push(paint(g, bodyPaint(base, light, h, y0)));
  const doorH = (h: number) => Math.min(1.2, h * 0.5);
  /** the front: door at the bottom centre, the dial above it, grille panels each side (or above for a narrow body) */
  const front = (w: number, h: number, y0: number, z: number, opts: { grilles?: boolean; dialR?: number; doorFlush?: boolean } = {}) => {
    const dh = doorH(h);
    parts.push(...doorKit(z, y0, DOOR_W, dh));
    const zone = h - dh - 0.2, cy = y0 + dh + 0.1 + zone / 2;
    const r = opts.dialR ?? Math.min(0.46, zone * 0.4, w * 0.16);
    const wide = w > h * 1.1 && opts.grilles !== false;
    parts.push(...dialKit(0, cy, z, r));
    if (zone > 0.5) parts.push(...waveArcs(0, cy, z, r * 0.9).slice(0, 1));
    if (wide) {
      for (const sx of [-1, 1]) {
        parts.push(...grilleKit(sx * (w / 2 - 0.55 - w * 0.06), cy, z, Math.min(0.85, w * 0.2), Math.min(zone * 0.9, 0.95), trim));
        parts.push(...knob(sx * (r + 0.32), cy, z, 0.1));
      }
    } else if (zone > 0.9) parts.push(...knob(-r - 0.3, cy, z, 0.1), ...knob(r + 0.3, cy, z, 0.1));
    lastDoor = { y: y0 + dh / 2, z: z + 0.02, w: DOOR_W, h: dh };
  };
  switch (kind) {
    case 'box': {
      body(rbox(3.0, 2.0, 1.5), 2.0);
      zf = 0.75 + 0.1; top = 2.0; xr = 1.1;
      front(3.0, 2.0, 0, zf, { grilles: true });
      break;
    }
    case 'round': {
      // a round radio standing on a low stand: the disc is the dial, the stand holds the door
      body(rbox(2.5, 1.0, 1.3), 1.0);
      const disc = new THREE.CylinderGeometry(1.3, 1.3, 1.0, 22).rotateX(Math.PI / 2);
      parts.push(paint(disc, (x, y) => mix(bodyPaint(base, light, 2.6, 0.6)(x, y + 1.9, 0), light, smooth(1.0, 1.3, Math.hypot(x, y)) * 0.4)).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 1.0 + 1.3 - 0.05, 0)));
      parts.push(at(solid(new THREE.TorusGeometry(1.3, 0.07, 5, 24), trim), 0, 2.25, 0.5));
      parts.push(...dialKit(0, 2.3, 0.51, 0.82, 0.9), ...knob(-0.95, 1.4, 0.5, 0.1), ...knob(0.95, 1.4, 0.5, 0.1));
      zf = 0.75;
      parts.push(...doorKit(zf, 0, DOOR_W, 0.85));
      lastDoor = { y: 0.425, z: zf + 0.02, w: DOOR_W, h: 0.85 };
      top = 3.55; xr = 0.9;
      break;
    }
    case 'tall': {
      body(rbox(1.95, 3.1, 1.4), 3.1);
      zf = 0.8; top = 3.1; xr = 0.7;
      const dh = 1.2;
      parts.push(...doorKit(zf, 0, DOOR_W, dh));
      parts.push(...dialKit(0, 1.9, zf, 0.52, 0.5), ...waveArcs(0, 1.9, zf, 0.5).slice(0, 1));
      parts.push(...grilleKit(0, 2.55, zf, 1.4, 0.8, trim), ...knob(-0.7, 1.9, zf, 0.1), ...knob(0.7, 1.9, zf, 0.1));
      lastDoor = { y: dh / 2, z: zf + 0.02, w: DOOR_W, h: dh };
      break;
    }
    case 'cube': {
      body(rbox(2.4, 2.4, 2.4, 0, 0.34, 0.12), 2.4);
      zf = 1.3; top = 2.4; xr = 0.9;
      front(2.4, 2.4, 0, zf, { grilles: false, dialR: 0.5 });
      parts.push(...grilleKit(0, 2.1, zf, 1.5, 0.28, trim));
      break;
    }
    case 'pocket': {
      body(rbox(3.4, 1.7, 0.95, 0, 0.3), 1.7);
      zf = 0.475 + 0.1; top = 1.7; xr = 1.2;
      front(3.4, 1.7, 0, zf, { grilles: true, dialR: 0.36 });
      // a carrying strap over the top
      parts.push(at(solid(new THREE.TorusGeometry(0.62, 0.05, 4, 12, Math.PI), '#8f5a44'), 0.9, 1.7, 0, 0, 0, 0, [1, 0.7, 1]));
      break;
    }
    case 'arch': {
      // a rounded-top radio (a cathedral set): rectangle with a semicircle roof
      const s = new THREE.Shape(), w = 2.5, r0 = w / 2, hh = 2.0;
      s.moveTo(-w / 2, 0);
      s.lineTo(w / 2, 0);
      s.lineTo(w / 2, hh);
      s.absarc(0, hh, r0, 0, Math.PI, false);
      s.lineTo(-w / 2, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 2, curveSegments: 12 });
      g.translate(0, 0, -0.65);
      body(g, hh + r0);
      zf = 0.65 + 0.1; top = hh + r0; xr = 0.9;
      const dh = 1.15;
      parts.push(...doorKit(zf, 0, DOOR_W, dh));
      parts.push(...dialKit(0, 1.95, zf, 0.5), ...waveArcs(0, 1.95, zf, 0.5).slice(0, 1), ...knob(-0.78, 1.95, zf, 0.1), ...knob(0.78, 1.95, zf, 0.1));
      parts.push(...grilleKit(0, 2.78, zf, 1.0, 0.36, trim));
      lastDoor = { y: dh / 2, z: zf + 0.02, w: DOOR_W, h: dh };
      break;
    }
    case 'wedge': {
      // a 60s slanted set: a trapezoid front outline, wider at the foot
      const s = new THREE.Shape();
      s.moveTo(-1.6, 0);
      s.lineTo(1.6, 0);
      s.lineTo(1.25, 2.2);
      s.lineTo(-1.25, 2.2);
      s.lineTo(-1.6, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2, curveSegments: 4 });
      g.translate(0, 0, -0.6);
      body(g, 2.2);
      zf = 0.7 + 0.1; top = 2.3; xr = 0.9;
      const dh = 1.1;
      parts.push(...doorKit(zf, 0, DOOR_W, dh));
      parts.push(...dialKit(0, 1.65, zf, 0.4), ...knob(-0.7, 1.65, zf, 0.1), ...knob(0.7, 1.65, zf, 0.1));
      parts.push(...grilleKit(-0.85, 1.58, zf, 0.5, 0.7, trim), ...grilleKit(0.85, 1.58, zf, 0.5, 0.7, trim));
      lastDoor = { y: dh / 2, z: zf + 0.02, w: DOOR_W, h: dh };
      break;
    }
    case 'step': {
      // a stepped set: a wide lower body and a narrower upper body set back (the speaker tower)
      body(rbox(3.0, 1.55, 1.6), 1.55);
      parts.push(paint(rbox(1.9, 1.1, 1.2, 1.55, 0.26), bodyPaint(base, light, 1.1, 1.55)));
      zf = 0.8 + 0.1; top = 2.65; xr = 0.7;
      const dh = 1.15;
      parts.push(...doorKit(zf, 0, DOOR_W, dh));
      parts.push(...grilleKit(-1.0, 0.85, zf, 0.7, 0.9, trim), ...grilleKit(1.0, 0.85, zf, 0.7, 0.9, trim));
      parts.push(...dialKit(0, 1.98, 0.6 + 0.1, 0.4), ...knob(-0.7, 1.98, 0.7, 0.09), ...knob(0.7, 1.98, 0.7, 0.09));
      lastDoor = { y: dh / 2, z: zf + 0.02, w: DOOR_W, h: dh };
      break;
    }
  }
  const ant = antennaKit(-xr, top - 0.05, -0.1, 2.2, 0.22);
  parts.push(...ant.parts);
  lastTip = ant.tip.clone();
  return merge(parts);
}

/** a small cloud islet: a ring of flattened puffs round a taller centre, warm cream with a coral shadow underneath; top at about y = 0.35 */
function puffCluster(seed: number, r = 1.9): G {
  const parts: G[] = [];
  const n = r > 3 ? 9 : 5;
  /** a flattened puff whose crown is at topY */
  const puff = (x: number, topY: number, z: number, rad: number, sy: number) => {
    const y = topY - rad * sy;
    const g = new THREE.SphereGeometry(rad, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.72);
    const pa = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const a = Math.atan2(pa.getZ(i), pa.getX(i)), l = 1 + 0.07 * Math.sin(a * 3 + seed * 1.3 + pa.getY(i) * 3);
      pa.setXYZ(i, pa.getX(i) * l, pa.getY(i) * sy, pa.getZ(i) * l);
    }
    g.translate(x, y, z);
    parts.push(paint(g, (px, py, pz) => mix(mix('#fff7ee', '#ffffff', smooth(y, y + rad * sy, py) * 0.7), '#f2b79d', (1 - smooth(y - rad * sy, y + rad * sy * 0.2, py)) * 0.6 + 0.08 * hash(Math.floor(px * 4), Math.floor(pz * 4), seed))));
  };
  puff(0, 0.36, 0, r * 0.72, r > 3 ? 0.22 : 0.4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed * 0.7, rr = r * (0.78 + 0.18 * hash(i, seed)), s = r * (0.34 + 0.12 * hash(i + 3, seed));
    puff(Math.cos(a) * rr, 0.12 + 0.12 * hash(i + 7, seed), Math.sin(a) * rr, s * 1.25, r > 3 ? 0.3 : 0.5);
  }
  return merge(parts);
}

// ---- the pennant atlas (one canvas, 4 x 2 cells, the shared word painter) ----------------------------------------------------------
export const PEN_W = 512, PEN_H = 256;
/** the pennant's hoist edge sits on the antenna: width x height in world units */
export const PEN_SIZE = { w: 1.7, h: 0.86 };
export function drawPennants(g: CanvasRenderingContext2D, words: string[], family: string) {
  const W = PEN_W, H = PEN_H;
  g.clearRect(0, 0, W * 4, H * 2);
  words.forEach((w, i) => {
    const x0 = (i % 4) * W, y0 = Math.floor(i / 4) * H;
    const [base, light] = DOME_COLORS[i % DOME_COLORS.length];
    g.save();
    g.translate(x0, y0);
    // a swallowtail pennant: hoist edge on the left, the tail notched
    const cloth = new Path2D();
    cloth.moveTo(14, 18);
    cloth.quadraticCurveTo(W / 2, 28, W - 14, 20);
    cloth.lineTo(W - 92, H / 2);
    cloth.lineTo(W - 14, H - 22);
    cloth.quadraticCurveTo(W / 2, H - 12, 14, H - 18);
    cloth.closePath();
    g.save();
    g.clip(cloth);
    const grd = g.createLinearGradient(0, 0, W, 0);
    grd.addColorStop(0, '#fff6e6');
    grd.addColorStop(1, mix('#fff6e6', light, 0.55).getStyle());
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    // soft folds and a colour band along the top and bottom
    g.globalAlpha = 0.5;
    g.fillStyle = base;
    g.fillRect(0, 0, W, 34);
    g.fillRect(0, H - 34, W, 34);
    g.globalAlpha = 0.1;
    g.fillStyle = '#8a6a44';
    for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    g.globalAlpha = 1;
    g.restore();
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(122,82,52,0.75)';
    g.stroke(cloth);
    // the loops it hangs from (hoist edge)
    for (const ty of [34, H - 34]) {
      g.fillStyle = '#c8a46a';
      g.beginPath();
      g.arc(10, ty, 8, 0, Math.PI * 2);
      g.fill();
    }
    let fs = Math.min(110, Math.floor((W - 150) / Math.max(2.2, w.length * 0.95)));
    g.font = wordFontSpec(fs);
    while (g.measureText(w).width > W - 170 && fs > 36) g.font = wordFontSpec((fs -= 4));
    g.save();
    g.translate(W / 2 - 22, H / 2 + 2);
    paintWord(g, [w], fs, () => 8, { ink: '#5b3a22', seed: w.length * 11 + fs });
    g.restore();
    g.restore();
  });
}

/**
 * the ink as a painted rim instead of a hull (zero extra triangles, no extra draw): where the surface turns away from the eye the colour
 * goes to the meadow ink's warm brown, a soft-edged band like a brush line
 */
function rimInk(m: THREE.Material, key: string, width = 0.3) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, rr) => {
    prev?.call(m, sh, rr);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
  { float rim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.22, 0.15), smoothstep(${(1 - width).toFixed(3)}, ${(1 - width * 0.45).toFixed(3)}, rim) * 0.85); }`,
    );
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'rimink' + key;
  m.needsUpdate = true;
}

// ---- My Dome: the tube radio with a dome top, growing by adding parts (stages 0..8) ------------------------------------------------------
/** My Dome's scale per stage 1..8 (stage 0 is the single little radio on a cloud puff) */
export const DOME_STAGE_SCALE = [0, 0.5, 0.56, 0.62, 0.7, 0.78, 0.86, 0.94, 1];
const HOME_H = 10;
/** the cabinet at stage-8 size: 8.4 wide, 4.4 tall, 5 deep, its base at y = 0.35 on the cloud base */
const CAB = { w: 8.4, h: 4.4, d: 5, y0: 0.35 };
/** stage 0: a single little radio on a cloud puff (about 1.6 wide) */
function sproutGeo(): G {
  const parts: G[] = [puffCluster(5, 1.5)];
  const cab = paint(rbox(1.7, 1.15, 0.9, 0.3, 0.2, 0.07), bodyPaint('#c98a5e', '#e2b184', 1.15, 0.3));
  parts.push(cab);
  parts.push(...dialKit(0, 0.95, 0.55, 0.27, 0.8), ...grilleKit(-0.55, 0.62, 0.55, 0.4, 0.26, '#e9c29c'), ...knob(0.55, 0.65, 0.5, 0.07));
  parts.push(...antennaKit(-0.55, 1.42, -0.05, 0.9, 0.2).parts);
  return merge(parts);
}
/** the parts at stage-8 size (local: the centre at 0, the door toward +z), each with the stages it is shown in */
function homeParts(): { from: number; to: number; g: G; cap?: boolean }[] {
  const out: { from: number; to: number; g: G; cap?: boolean }[] = [];
  const { w, h, d, y0 } = CAB;
  const zf = d / 2 + 0.1;
  const wood = (x: number, y: number, z: number) => mix(mix('#c98a5e', '#dea77a', smooth(y0 + h * 0.4, y0 + h, y) * 0.6), '#b0714a', hash(Math.floor(x * 5), Math.floor(y * 5), Math.floor(z * 5)) * 0.25);
  // 1+: the cloud base and the cabinet with its round door and a small dial window
  {
    const ps: G[] = [puffCluster(1, 5.6)];
    ps.push(paint(rbox(w, h, d, y0, 0.5, 0.14), wood));
    // cream trim bands at the foot
    ps.push(at(solid(new THREE.BoxGeometry(w + 0.1, 0.22, d + 0.1), '#f4e6cf'), 0, y0 + 0.11, 0));
    ps.push(...doorKit(zf, y0 + 0.18, 1.1, 1.9));
    ps.push(...dialKit(0, y0 + 3.15, zf, 0.98, 0.65));
    out.push({ from: 1, to: 8, g: merge(ps) });
  }
  // 1-6: a short antenna on the cabinet roof (the dome stage carries a tall one)
  out.push({ from: 1, to: 6, g: merge(antennaKit(-2.6, y0 + h, -0.4, 2.3, 0.2).parts) });
  // 2+: the speaker cloth bands each side of the door, two knobs flanking the dial
  {
    const ps: G[] = [];
    for (const sx of [-1, 1]) ps.push(...grilleKit(sx * 2.7, y0 + 1.35, zf, 2.1, 1.7, '#ecd2ae', '#8a5440'), ...knob(sx * 1.7, y0 + 3.15, zf, 0.2), ...knob(sx * 2.25, y0 + 3.15, zf, 0.16));
    out.push({ from: 2, to: 8, g: merge(ps) });
  }
  // 3+: a round step before the door, three little bunting flags over the dial
  {
    const ps: G[] = [at(paint(new THREE.CylinderGeometry(1.4, 1.55, 0.26, 12, 1, false, 0, Math.PI), (x, y, z) => mix('#fbeedd', '#e9d4b8', hash(x * 5, z * 5))), 0, y0 + 0.02, zf + 0.15, 0, -Math.PI / 2)];
    const cols = ['#f19a86', '#f6cf7a', '#9fd6c4', '#f4a9bf'];
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7, x = -3.0 + t * 6, y = y0 + h - 0.25 - 0.45 * Math.sin(Math.PI * t) + 0.0;
      const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.2, 0, 0), new THREE.Vector3(0.2, 0, 0), new THREE.Vector3(0, -0.46, 0)]);
      tri.computeVertexNormals();
      ps.push(at(solid(tri, cols[i % 4]), x, y, zf + 0.12));
      const back = tri.clone();
      ps.push(at(solid(flipTri(back), cols[i % 4]), x, y, zf + 0.12));
    }
    out.push({ from: 3, to: 8, g: merge(ps) });
  }
  // 4+: the hall's roof: a cream cornice slab over the cabinet
  out.push({ from: 4, to: 8, g: merge([paint(rbox(w + 0.7, 0.42, d + 0.7, y0 + h - 0.05, 0.2, 0.08), (x, y, z) => mix('#fbeedd', '#efd9bd', hash(Math.floor(x * 3), Math.floor(z * 3)) * 0.5))]) });
  // 5+: two speaker towers beside the hall
  {
    const ps: G[] = [];
    for (const sx of [-1, 1]) {
      const cx = sx * (w / 2 + 1.15);
      ps.push(paint(rbox(1.9, 3.4, 2.4, 0.3, 0.3, 0.1), wood).applyMatrix4(new THREE.Matrix4().makeTranslation(cx, 0, 0.3)));
      ps.push(...grilleKit(cx, 1.5, 1.55, 1.3, 2.0, '#ecd2ae', '#8a5440'));
      ps.push(at(solid(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 12).rotateX(Math.PI / 2), '#e0b060'), cx, 3.1, 1.52));
    }
    out.push({ from: 5, to: 8, g: merge(ps) });
  }
  // 6+: a brass bezel ring round the dial and wave arcs over it
  {
    const ps: G[] = [at(solid(new THREE.TorusGeometry(1.08, 0.1, 5, 24), '#d8a058'), 0, y0 + 3.15, zf + 0.04)];
    ps.push(at(solid(new THREE.RingGeometry(1.35, 1.5, 12, 1, Math.PI * 0.18, Math.PI * 0.64), '#c97a5e'), 0, y0 + 3.15, zf + 0.04), at(solid(new THREE.RingGeometry(1.66, 1.81, 12, 1, Math.PI * 0.2, Math.PI * 0.6), '#c97a5e'), 0, y0 + 3.15, zf + 0.04));
    out.push({ from: 6, to: 8, g: merge(ps) });
  }
  // 7+: the dome: a sunburst of apricot and cream segments, a round exit window, a tall antenna from the crown (the cap, tinted by the host)
  {
    const top = y0 + h + 0.3, R = 3.1;
    const dome = new THREE.SphereGeometry(R, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1, 0.78, 0.82);
    dome.translate(0, top - 0.05, 0);
    const cap: G[] = [paintTri(dome, (x, y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 24) % 2 ? mix('#fbd5b4', '#f6bd96', smooth(top, top + R * 0.78, y) * 0.5) : mix('#fff3e2', '#fbe3cb', smooth(top, top + R * 0.78, y) * 0.5)))];
    cap.push(at(solid(new THREE.TorusGeometry(R * 1.0, 0.13, 5, 28), '#e0b060').rotateX(Math.PI / 2), 0, top - 0.05, 0, 0, 0, 0, [1, 0.82, 1]));
    // the exit window: a round porthole on the dome's front
    const wy = top + 1.35, wz = Math.sqrt(Math.max(0, 1 - ((wy - top + 0.05) / (R * 0.78)) ** 2)) * R * 0.82 - 0.02;
    cap.push(at(solid(new THREE.TorusGeometry(0.5, 0.09, 5, 16), '#d8a058'), 0, wy, wz + 0.04), at(paint(new THREE.CircleGeometry(0.46, 14), (x, y) => (y > 0.1 && x < -0.05 ? '#d9eef2' : '#9fc6d0')), 0, wy, wz + 0.02));
    out.push({ from: 7, to: 8, g: merge(cap), cap: true });
    out.push({ from: 7, to: 8, g: merge(antennaKit(0, top + R * 0.78 - 0.18, 0, 3.2, 0.1).parts) });
  }
  // 8+: a second antenna on the cornice, and a pennant string from the crown to a pole by the left tower
  {
    const ps: G[] = [...antennaKit(3.0, y0 + h + 0.35, -0.5, 2.6, -0.2).parts];
    const poleX = -w / 2 - 3.1, poleZ = 1.6;
    ps.push(at(solid(new THREE.CylinderGeometry(0.07, 0.1, 5.2, 5, 1, true), '#a3714a'), poleX, 2.6, poleZ));
    const A = new THREE.Vector3(0, y0 + h + 0.3 + 3.1 * 0.78 + 2.7, 0), B = new THREE.Vector3(poleX, 5.0, poleZ), cols = ['#f19a86', '#f6cf7a', '#9fd6c4', '#9cc3ee', '#c7aee8', '#f4a9bf'];
    for (let i = 0; i < 13; i++) {
      const t = (i + 0.5) / 13, p = A.clone().lerp(B, t);
      p.y -= 1.0 * Math.sin(Math.PI * t);
      const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.22, 0, 0), new THREE.Vector3(0.22, 0, 0), new THREE.Vector3(0, -0.5, 0)]);
      tri.computeVertexNormals();
      const yaw = Math.atan2(B.x - A.x, B.z - A.z) + Math.PI / 2;
      ps.push(at(solid(tri.clone(), cols[i % cols.length]), p.x, p.y, p.z, 0, yaw), at(solid(flipTri(tri), cols[i % cols.length]), p.x, p.y, p.z, 0, yaw));
    }
    out.push({ from: 8, to: 8, g: merge(ps) });
  }
  return out;
}
/** the same triangle wound the other way (a back face for a one-sided pennant) */
function flipTri(g: G): G {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1);
    p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
    p.setXYZ(i + 2, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

type Keep = <T extends { dispose(): void }>(x: T) => T;
type LoadGlb = (url: string) => Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null>;

/**
 * Builds My Dome + the 8 oshi domes on the meadow's tree spots (home + ring). All procedural: they show at once. Draws: the 8 cottages with
 * their islets and antennas 1, the pennants 1; My Dome 1 (+ its cap from stage 7, tinted by the host's member colour, + the stage-0 sprout).
 */
export function createDomeIslands(keep: Keep, trees: TreeSpot[], _loadGlb: LoadGlb, look: ReefLook = {}): ReefIslands {
  void _loadGlb;
  const group = new THREE.Group();
  group.name = 'dome';
  const home = trees.find((t) => t.kind === 'home');
  const ring = trees.filter((t) => t.kind === 'ring');
  const SCALE = QN('domescale', 1), LAND_Y = QN('domeland', 0.22);
  const INK = look.hull && Q().get('domeink') !== '0';
  const vc = keep(toon({ vertexColors: true }, 'domevc'));
  look.paint?.(vc, 2.2, 'domevc', 0.26);
  if (INK) rimInk(vc, 'vc', 0.26);
  // every door faces the plaza's start (where the player comes from)
  const yawOf = (t: TreeSpot) => Math.atan2(START.x - t.x, START.z - t.z);
  const place = (t: TreeSpot, lift = LAND_Y) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, lift, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawOf(t), 0)), new THREE.Vector3(SCALE, SCALE, SCALE));
  const doors: ReefIslands['doors'] = [];
  const words = ring.map((t, i) => t.word ?? DOME_WORDS[i % DOME_WORDS.length]);
  const tips: THREE.Vector3[] = [];
  const parts: G[] = [];
  ring.forEach((t, i) => {
    const radio = radioGeo(DOME_RADIOS[i % DOME_RADIOS.length], DOME_COLORS[i % DOME_COLORS.length]);
    const m = place(t);
    parts.push(radio.applyMatrix4(m));
    parts.push(puffCluster(i + 2).applyMatrix4(place(t, 0)));
    tips.push(lastTip.clone());
    const dp = new THREE.Vector3(0, lastDoor.y, lastDoor.z).applyMatrix4(m);
    doors.push({ uid: t.uid, x: dp.x, y: dp.y, z: dp.z, w: lastDoor.w * SCALE, h: lastDoor.h * SCALE });
  });
  if (ring.length) {
    const lm = new THREE.Mesh(keep(merge(parts)), vc);
    lm.frustumCulled = false;
    group.add(lm);
  }
  // the pennants: one atlas, one draw; cloth with a billow and a gentle flutter in the vertex shader
  const uTime = { value: 0 };
  if (ring.length) {
    const cv = document.createElement('canvas');
    cv.width = PEN_W * 4;
    cv.height = PEN_H * 2;
    const g2 = cv.getContext('2d')!;
    const fallback = '"Hiragino Maru Gothic ProN", "M PLUS Rounded 1c", sans-serif';
    drawPennants(g2, words, fallback);
    const atlas = keep(new THREE.CanvasTexture(cv));
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = 4;
    void ensureWords(words).then(() => {
      drawPennants(g2, words, fallback);
      atlas.needsUpdate = true;
    });
    const { w: PW, h: PH } = PEN_SIZE;
    const sg: G[] = ring.map((t, i) => {
      const g = new THREE.PlaneGeometry(PW, PH, 10, 4);
      const uv = g.attributes.uv, p = g.attributes.position;
      const cx = (i % 4) / 4, cy = 1 - Math.floor(i / 4) / 2;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy - 0.5 + uv.getY(k) / 2);
      for (let k = 0; k < p.count; k++) {
        const fx = p.getX(k) / PW + 0.5, fy = 0.5 - p.getY(k) / PH;
        p.setZ(k, 0.1 * Math.sin(Math.PI * fx) * (0.3 + 0.7 * fy) + 0.03 * Math.sin(fx * Math.PI * 4) * fy);
      }
      const wgt = new Float32Array(p.count);
      for (let k = 0; k < p.count; k++) wgt[k] = (p.getX(k) / PW + 0.5);
      g.setAttribute('aFlut', new THREE.BufferAttribute(wgt, 1));
      g.setAttribute('aCellU', new THREE.BufferAttribute(new Float32Array(p.count).fill(cx), 1));
      g.computeVertexNormals();
      const tip = tips[i];
      g.applyMatrix4(place(t).multiply(new THREE.Matrix4().makeTranslation(tip.x + PW / 2 + 0.03, tip.y - PH / 2 - 0.04, tip.z)));
      return g;
    });
    const sm = keep(toon({ map: atlas, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }, 'domepen'));
    const inner = sm.onBeforeCompile;
    sm.onBeforeCompile = (sh, rr) => {
      sh.uniforms.uTime = uTime;
      sh.uniforms.uFlut = { value: CALM ? 0 : 1 };
      sh.vertexShader = 'attribute float aFlut;\nattribute float aCellU;\nvarying float vCellU;\nuniform float uTime;\nuniform float uFlut;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCellU = aCellU;\ntransformed += uFlut * (normal * aFlut * aFlut * 0.1 * sin(uTime * 2.4 + position.x * 2.6) + vec3(0.0, 1.0, 0.0) * aFlut * 0.02 * sin(uTime * 3.1 + position.x * 3.0));',
      );
      // seen from behind, the cloth shows its word the right way round (mirrored within its own atlas cell)
      sh.fragmentShader = 'varying float vCellU;\n' + sh.fragmentShader.replace(
        '#include <map_fragment>',
        '#ifdef USE_MAP\n  vec2 penUv = vMapUv;\n  if (!gl_FrontFacing) penUv.x = 2.0 * vCellU + 0.25 - penUv.x;\n  diffuseColor *= texture2D(map, penUv);\n#endif',
      );
      inner?.call(sm, sh, rr);
    };
    const k0 = sm.customProgramCacheKey.bind(sm);
    sm.customProgramCacheKey = () => k0() + 'flut';
    const flags = new THREE.Mesh(keep(mergeGeometries(sg)!), sm);
    flags.frustumCulled = false;
    group.add(flags);
  }
  // My Dome: the sprout (stage 0), the body and the cap live in one group scaled per stage at My Dome's centre
  const homeGrp = new THREE.Group();
  const partsList = home ? homeParts() : [];
  const body = new THREE.Mesh(new THREE.BufferGeometry(), vc);
  body.frustumCulled = false;
  // the cap takes the host's member colour (null = as painted): its own material, so one colour multiply and no shader
  const capMat = keep(toon({ vertexColors: true }, 'domecap'));
  look.paint?.(capMat, 2.2, 'domecap', 0.26);
  if (INK) rimInk(capMat, 'cap', 0.26);
  const cap = new THREE.Mesh(new THREE.BufferGeometry(), capMat);
  cap.frustumCulled = false;
  const sprout = home ? new THREE.Mesh(keep(sproutGeo()), vc) : null;
  if (sprout) sprout.frustumCulled = false;
  const setHomeTint = (hex: string | null) => {
    capMat.color.set('#ffffff');
    if (hex) capMat.color.lerp(new THREE.Color(hex), 0.55);
  };
  setHomeTint(look.homeTint ?? null);
  if (home) {
    homeGrp.position.set(home.x, LAND_Y, home.z);
    homeGrp.rotation.y = yawOf(home);
    homeGrp.add(body, cap);
    if (sprout) homeGrp.add(sprout);
    group.add(homeGrp);
  }
  let stageNow = 8;
  const setHomeStage = (s0: number) => {
    const s = Math.max(0, Math.min(8, Math.round(s0)));
    stageNow = s;
    homeGrp.scale.setScalar(s === 0 ? 1 : DOME_STAGE_SCALE[s]);
    if (sprout) sprout.visible = s === 0;
    const use = partsList.filter((p) => p.from <= s && s <= p.to);
    const swap = (m: THREE.Mesh, gs: G[]) => {
      const old = m.geometry;
      m.geometry = gs.length ? merge(gs) : new THREE.BufferGeometry();
      old.dispose();
      m.visible = gs.length > 0;
    };
    swap(body, use.filter((p) => !p.cap).map((p) => p.g.clone()));
    swap(cap, use.filter((p) => p.cap).map((p) => p.g.clone()));
    return s === 0 ? 1.8 : HOME_H * DOME_STAGE_SCALE[s];
  };
  const BOB = Q().get('domebob') === '0' || CALM ? 0 : 0.04;
  return {
    group,
    setHomeTint,
    update() {},
    doors,
    foam: null,
    setHomeStage,
    homeStage: () => stageNow,
    homeGrowthTris: () => ((body.geometry.attributes.position?.count ?? 0) + (cap.geometry.attributes.position?.count ?? 0)) / 3,
    tick(dt) {
      uTime.value += dt;
      group.position.y = BOB * Math.sin(uTime.value * 0.8);
    },
    dispose() {},
  };
}
