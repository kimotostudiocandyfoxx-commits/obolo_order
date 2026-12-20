/**
 * The MOON form of Bati (owner 12/20, option 1 "plain oval" of design/concepts/moon/bati): a very small, palm-sized, roughly oval
 * body in the Moon's own colours (cream, pale lavender, silver; no red), the SAME code-drawn face as every Bati (faceTexture), a
 * little two-lobed tuft and two tiny feet, and a pair of cute painted wings in one of three styles:
 *   1 soft rounded butterfly wings (cream + lavender, dry-brush veins, a tiny crescent mark)
 *   2 crescent-moon wings (each wing a small thick crescent, cream with a lavender inner edge)
 *   3 feathery cloud-puff wings (layered pastel feather tips with a silver brush edge)
 * Everything is painted procedurally on canvases with seeded brush stamps (dry-brush bristle strokes, wobbly ink edges): flat
 * watercolour, no glow / bloom, no emoji. The cost is body + face + tuft + feet + 2 wings = 6 small meshes, about 1.5k triangles,
 * the wings share one geometry and one texture.
 *
 * The motion is the Jupiter Bati's own (planetmini/scene.ts propTick): a slow squash `sin(t * 2.4)`, wings flapping about their
 * flank hinge with `0.18 + 0.22 * sin(t * 6.5)` (rotation order and signs as flankWings), blinking every 3.2 s; the follow offset,
 * bob and facing belong to the plaza (moonWorld), exactly as for the Jupiter form. Added: a slight wing-tip lag.
 * Framework-free (three only); the pure helpers are exported for tests.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { faceTexture } from './partner';

export type MoonWing = 1 | 2 | 3;
export const MOON_WING_DEFAULT: MoonWing = 1;
export const MOON_WING_NAMES: Record<MoonWing, string> = { 1: 'butterfly', 2: 'crescent', 3: 'cloud-puff' };

/** the Jupiter Bati's own rates (planetmini/scene.ts propTick) */
export const FLAP_RATE = 6.5, SQUASH_RATE = 2.4;
/** the wing flap angle about the hinge (radians), the same `0.18 + 0.22 sin(t * 6.5)` as the Jupiter wings; `amp` scales the swing (idle = small) */
export function flapAngle(t: number, amp = 1): number { return 0.18 + 0.22 * amp * Math.sin(t * FLAP_RATE); }
/** the tip lags the root: the extra bend (radians) at the tip is the difference to the flap a little earlier (a phase lag of `lag` rad) */
export function tipLag(t: number, amp = 1, lag = 0.75): number { return 0.22 * amp * (Math.sin(t * FLAP_RATE - lag) - Math.sin(t * FLAP_RATE)); }
/** `?batiwing=1|2|3` (a bad value falls back to the default) */
export function parseWing(v: string | null | undefined): MoonWing { const n = Number(v); return n === 1 || n === 2 || n === 3 ? n : MOON_WING_DEFAULT; }


/** how the Bluena (the item box) is carried: 1 hugged in front by two nubs, 2 hanging from the tuft on a ribbon (a damped pendulum), 3 balanced on the back between the wings */
export type MoonCarry = 1 | 2 | 3;
/** owner 12/20: the Bluena's cloud FOLLOWS Bati as a set, so by default Bati carries nothing (?carry=1|2|3 still shows the variants) */
export const MOON_CARRY_DEFAULT: MoonCarry | 0 = 0;
export const MOON_CARRY_NAMES: Record<MoonCarry, string> = { 1: 'hug', 2: 'lantern', 3: 'on-back' };
export function parseCarry(v: string | null | undefined): MoonCarry | 0 { const n = Number(v); return n === 1 || n === 2 || n === 3 ? n : MOON_CARRY_DEFAULT; }
/** the hand-sized Bluena placeholder: about 0.47 of the Bati body height (diameter) until the real model lands */
export const CARRY_R = 0.2;

/** a damped pendulum angle (rad) and its rate: theta'' = -w2 theta - c theta' + drive (semi-implicit Euler, stable for dt <= 0.05) */
export type Pend = { a: number; v: number };
export function stepPendulum(p: Pend, drive: number, dt: number, w2 = 38, c = 3.2): Pend {
  const v = p.v + (-w2 * p.a - c * p.v + drive) * dt;
  return { a: p.a + v * dt, v };
}

/* ---------------------------------------------------------------------------------------------------------------- painting */
export const PAL = {
  cream: '#fff3d6', cream2: '#f7e4b4', creamDeep: '#ecd49a', lav: '#d4c6f0', lav2: '#b9a6e2', lavDeep: '#8d78bd', ink: '#8f7bb0',
  silver: '#cdd3e0', silver2: '#aeb7c9', white: '#fffaf0',
};
/** a small seeded generator (mulberry32) */
export function rng(seed: number) { let a = seed >>> 0; return () => { a += 0x6d2b79f5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type R = () => number;
type P = [number, number];
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** a dry-brush stroke along a polyline: many thin bristle lines, broken by random gaps, a little uneven in alpha */
function dryStroke(c: CanvasRenderingContext2D, r: R, pts: P[], width: number, col: string, alpha: number, bristle = 1.7) {
  const n = Math.max(3, Math.round(width / bristle));
  c.save(); c.lineCap = 'round'; c.strokeStyle = col;
  for (let i = 0; i < n; i++) {
    const off = (i / (n - 1) - 0.5) * width + (r() - 0.5) * bristle;
    c.setLineDash([14 + r() * 80, 4 + r() * 34]); c.lineDashOffset = r() * 120;
    c.lineWidth = bristle * (0.8 + r() * 0.8); c.globalAlpha = alpha * (0.45 + r() * 0.55);
    c.beginPath();
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      const x = pts[k][0] - (dy / l) * off, y = pts[k][1] + (dx / l) * off;
      if (k) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.stroke();
  }
  c.restore();
}
const bez = (p0: P, p1: P, p2: P, p3: P, n = 14): P[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]] as P; });
/** a wobbly hand-inked line over an already-built path: two passes with a small offset, so it reads as a painted edge */
function inkEdge(c: CanvasRenderingContext2D, r: R, path: () => void, col: string, w = 5) {
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = col;
  for (let k = 0; k < 2; k++) { c.save(); c.translate((r() - 0.5) * 2, (r() - 0.5) * 2); c.globalAlpha = k ? 0.5 : 0.85; c.lineWidth = w * (k ? 0.7 : 1); path(); c.stroke(); c.restore(); }
  c.restore();
}
/** a tiny crescent: a filled disc minus a shifted disc, with a hand-inked rim */
function crescentMark(c: CanvasRenderingContext2D, r: R, x: number, y: number, rad: number, rot: number, fill: string, ink: string) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.beginPath(); c.arc(0, 0, rad, 0, Math.PI * 2); c.clip();
  c.beginPath(); c.rect(-rad * 2, -rad * 2, rad * 4, rad * 4); c.arc(rad * 0.42, -rad * 0.1, rad * 0.82, 0, Math.PI * 2); c.clip('evenodd');
  c.fillStyle = fill; c.fillRect(-rad * 2, -rad * 2, rad * 4, rad * 4);
  c.restore();
  c.save(); c.translate(x, y); c.rotate(rot);
  inkEdge(c, r, () => { c.beginPath(); c.arc(0, 0, rad, 0.62 * Math.PI, 1.78 * Math.PI); c.arc(rad * 0.42, -rad * 0.1, rad * 0.82, 1.62 * Math.PI, 0.7 * Math.PI, true); }, ink, 2.4);
  c.restore();
}
/** soft pale flecks (silver / white) dabbed here and there: the brush's spatter, never a glow */
function fleck(c: CanvasRenderingContext2D, r: R, n: number, box: [number, number, number, number], cols: string[], size = 2.2) {
  c.save();
  for (let i = 0; i < n; i++) { c.globalAlpha = 0.35 + r() * 0.45; c.fillStyle = cols[i % cols.length]; c.beginPath(); c.ellipse(box[0] + r() * box[2], box[1] + r() * box[3], size * (0.5 + r()), size * (0.4 + r() * 0.8), r() * 3, 0, Math.PI * 2); c.fill(); }
  c.restore();
}
/** a smooth blob gradient wash inside the current clip (inner colour at the hinge, outer colour at the rim) */
function wash(c: CanvasRenderingContext2D, cx: number, cy: number, r0: number, r1: number, inner: string, mid: string, outer: string) {
  const g = c.createRadialGradient(cx, cy, r0, cx, cy, r1); g.addColorStop(0, inner); g.addColorStop(0.55, mid); g.addColorStop(1, outer);
  c.fillStyle = g; c.fillRect(0, 0, 512, 512);
}

export const WING_PX = 512;
/** the hinge of every wing texture (px): the wing grows to the right, the hinge at the left, a little below the middle */
export const HINGE: P = [14, 300];

/** wing 1: soft rounded butterfly wings: an upper and a lower lobe, cream inside, lavender at the rim, painted veins, a tiny crescent */
function paintButterfly(c: CanvasRenderingContext2D, r: R) {
  const upper = () => { c.beginPath(); c.moveTo(20, 292); c.bezierCurveTo(50, 130, 230, 14, 392, 34); c.bezierCurveTo(498, 50, 506, 182, 440, 252); c.bezierCurveTo(372, 312, 190, 318, 20, 300); c.closePath(); };
  const lower = () => { c.beginPath(); c.moveTo(20, 298); c.bezierCurveTo(150, 322, 360, 314, 392, 372); c.bezierCurveTo(416, 440, 318, 494, 226, 474); c.bezierCurveTo(118, 450, 40, 390, 20, 304); c.closePath(); };
  for (const [path, tint] of [[lower, 0.0], [upper, 1.0]] as const) {
    c.save(); path(); c.clip();
    wash(c, 30, 300, 6, 470, PAL.white, tint ? PAL.cream : PAL.cream2, tint ? PAL.lav : PAL.lav2);
    // veins: lavender dry-brush strokes fanning out from the hinge
    const tips: P[] = tint ? [[430, 64], [470, 140], [452, 214], [300, 60], [180, 90]] : [[370, 380], [330, 452], [240, 458], [150, 420]];
    for (const t of tips) { const mid: P = [(HINGE[0] + t[0]) / 2 + (r() - 0.5) * 30, (HINGE[1] + t[1]) / 2 + (r() - 0.5) * 30]; dryStroke(c, r, bez(HINGE, [mid[0] - 30, mid[1]], mid, t, 16), 5, PAL.lav2, 0.5); }
    // cream dry-brush sweeps over the inner part, lavender dabs toward the rim
    for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.22 + (tint ? 0 : 1.1), l = 220 + r() * 160; dryStroke(c, r, bez(HINGE, [HINGE[0] + Math.cos(a) * l * 0.3, HINGE[1] + Math.sin(a) * l * 0.5], [HINGE[0] + Math.cos(a) * l * 0.7, HINGE[1] + Math.sin(a) * l * 0.8], [HINGE[0] + Math.cos(a) * l, HINGE[1] + Math.sin(a) * l], 10), 16, i % 2 ? PAL.white : PAL.cream2, 0.35); }
    fleck(c, r, 26, [60, 40, 430, 430], [PAL.silver, PAL.white], 2.4);
    c.restore();
    inkEdge(c, r, path, PAL.ink, 5);
  }
  crescentMark(c, r, 392, 116, 30, -0.5, PAL.lavDeep, PAL.ink);
  crescentMark(c, r, 330, 392, 18, 0.3, PAL.lav2, PAL.ink);
}

/** wing 2: a thick small crescent moon per wing: cream, a lavender inner (concave) edge, hand-inked, a few silver flecks */
function paintCrescent(c: CanvasRenderingContext2D, r: R) {
  const O = { x: 236, y: 290, r: 205 }, I = { x: 306, y: 216, r: 166 };
  const full = () => { c.beginPath(); c.arc(O.x, O.y, O.r, 0, Math.PI * 2); };
  const hole = () => { c.beginPath(); c.arc(I.x, I.y, I.r, 0, Math.PI * 2); };
  c.save(); full(); c.clip();
  c.beginPath(); c.rect(0, 0, 512, 512); c.arc(I.x, I.y, I.r, 0, Math.PI * 2); c.clip('evenodd');
  wash(c, 40, 330, 6, 480, PAL.white, PAL.cream, PAL.cream2);
  // a lavender band hugging the inner (concave) edge, painted with the dry brush
  const rimPts = (rad: number, a0: number, a1: number): P[] => Array.from({ length: 30 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 29; return [I.x + Math.cos(a) * rad, I.y + Math.sin(a) * rad] as P; });
  for (const [rad, w, al, col] of [[I.r + 12, 40, 0.65, PAL.lav], [I.r + 30, 26, 0.5, PAL.lav2], [I.r + 4, 14, 0.5, PAL.lavDeep]] as const) dryStroke(c, r, rimPts(rad, 0.1 * Math.PI, 1.2 * Math.PI), w, col, al);
  // cream dry-brush strokes following the outer curve
  for (let i = 0; i < 8; i++) { const rad = O.r - 18 - i * 17; dryStroke(c, r, Array.from({ length: 24 }, (_, k) => { const a = 0.55 * Math.PI + (k / 23) * 0.9 * Math.PI; return [O.x + Math.cos(a) * rad, O.y + Math.sin(a) * rad] as P; }), 12, i % 2 ? PAL.cream2 : PAL.white, 0.4); }
  fleck(c, r, 22, [40, 60, 420, 420], [PAL.silver, PAL.white, PAL.lav], 2.6);
  c.restore();
  // inked rim: the outer circle outside the hole, the inner circle inside the outer
  c.save(); c.beginPath(); c.rect(0, 0, 512, 512); c.arc(I.x, I.y, I.r, 0, Math.PI * 2); c.clip('evenodd'); inkEdge(c, r, full, PAL.ink, 6); c.restore();
  c.save(); full(); c.clip(); inkEdge(c, r, hole, PAL.ink, 6); c.restore();
  crescentMark(c, r, 100, 360, 16, 0.9, PAL.lav2, PAL.ink);
}

/** wing 3: cloud-puff feathers: three layers of rounded feather tips (lavender behind, then lilac-cream, then cream in front), silver brush edge */
function paintFeathers(c: CanvasRenderingContext2D, r: R) {
  const layer = (n: number, len: number, wid: number, a0: number, a1: number, inner: string, outer: string, silver: boolean) => {
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / (n - 1), L = len * (0.9 + r() * 0.14), W = wid * (0.92 + r() * 0.16);
      c.save(); c.translate(HINGE[0], HINGE[1]); c.rotate(a);
      const feather = () => { c.beginPath(); c.moveTo(0, -W * 0.18); c.bezierCurveTo(L * 0.3, -W * 0.62, L * 0.86, -W * 0.6, L, -W * 0.08); c.bezierCurveTo(L * 1.03, W * 0.3, L * 0.9, W * 0.62, L * 0.62, W * 0.62); c.bezierCurveTo(L * 0.3, W * 0.62, L * 0.1, W * 0.4, 0, W * 0.18); c.closePath(); };
      feather(); c.save(); c.clip();
      const g = c.createLinearGradient(0, 0, L, 0); g.addColorStop(0, PAL.white); g.addColorStop(0.35, inner); g.addColorStop(1, outer);
      c.fillStyle = g; c.fillRect(-10, -W, L + 40, W * 2);
      for (let k = 0; k < 5; k++) dryStroke(c, r, bez([0, (k - 2) * W * 0.16], [L * 0.3, (k - 2) * W * 0.2], [L * 0.6, (k - 2) * W * 0.22], [L * 0.96, (k - 2) * W * 0.1], 10), 9, k % 2 ? PAL.white : outer, 0.3);
      dryStroke(c, r, [[L * 0.06, 0], [L * 0.92, 0]], 3, PAL.lav2, 0.5); // the shaft
      if (silver) dryStroke(c, r, bez([L * 0.5, -W * 0.6], [L * 0.86, -W * 0.62], [L * 1.04, -W * 0.3], [L * 0.98, W * 0.34], 12), 14, PAL.silver2, 0.7);
      c.restore();
      inkEdge(c, r, feather, PAL.ink, 4);
      c.restore();
    }
  };
  layer(5, 400, 124, -0.78, 0.36, PAL.lav, PAL.lav2, true);   // behind: long, lavender, silver tipped
  layer(5, 330, 118, -0.66, 0.46, '#ece3f8', PAL.lav, true);  // middle
  layer(4, 250, 106, -0.5, 0.56, PAL.cream, '#f3e7c6', false); // front: short, cream
  fleck(c, r, 30, [60, 60, 420, 420], [PAL.silver, PAL.white], 2.4);
  crescentMark(c, r, 90, 296, 15, 0.2, PAL.lavDeep, PAL.ink);
}

const wingCache = new Map<MoonWing, THREE.CanvasTexture>();
export function wingTexture(w: MoonWing): THREE.CanvasTexture {
  let t = wingCache.get(w);
  if (t) return t;
  const cv = mk(WING_PX, WING_PX), c = cv.getContext('2d')!, r = rng(1200 + w * 77);
  (w === 1 ? paintButterfly : w === 2 ? paintCrescent : paintFeathers)(c, r);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  wingCache.set(w, t);
  return t;
}

let bodyTex: THREE.CanvasTexture | null = null;
/** the body: cream gradient (a pale-lavender belly and a silver rim wash), dry-brush strokes following the curve, soft flecks */
function bodyTexture(): THREE.CanvasTexture {
  if (bodyTex) return bodyTex;
  const cv = mk(512, 256), c = cv.getContext('2d')!, r = rng(4242);
  const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, PAL.white); g.addColorStop(0.3, PAL.cream); g.addColorStop(0.68, PAL.cream2); g.addColorStop(1, PAL.lav);
  c.fillStyle = g; c.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 70; i++) { const y = 8 + r() * 240, x0 = r() * 512, l = 60 + r() * 140; dryStroke(c, r, bez([x0, y], [x0 + l * 0.3, y - 6 + r() * 12], [x0 + l * 0.7, y - 6 + r() * 12], [x0 + l, y + (r() - 0.5) * 10], 8), 8 + r() * 12, r() < 0.5 ? PAL.white : (y > 150 ? PAL.lav : PAL.creamDeep), 0.3); }
  fleck(c, r, 60, [0, 0, 512, 256], [PAL.white, PAL.silver, PAL.lav], 2.2);
  bodyTex = new THREE.CanvasTexture(cv); bodyTex.colorSpace = THREE.SRGBColorSpace; bodyTex.anisotropy = 4; bodyTex.wrapS = THREE.RepeatWrapping;
  return bodyTex;
}

/* ---------------------------------------------------------------------------------------------------------------- build */
export type MoonBati = {
  root: THREE.Group;
  /** wings flap amplitude 0..1 (1 = the plaza's flap), body lean (radians, forward) */
  state: { flapAmp: number; lean: number; /** 0..1: hold the Bluena up in front, bigger (the sofa presentation) */ presented: number; /** sideways / forward acceleration of the flight, drives the lantern's sway */ swayX: number; swayZ: number };
  setCarry: (c: MoonCarry | 0) => void;
  carry: () => MoonCarry | 0;
  /** where the Bluena is now (root space), for tests / hold offsets */
  carryPos: () => THREE.Vector3;
  setWing: (w: MoonWing) => void;
  wing: () => MoonWing;
  /** meshes and triangles (for the budget check) */
  stats: () => { meshes: number; tris: number };
  tick: (dt: number) => void;
  dispose: () => void;
};

/** body size: an oval of 0.5 x 0.43 x 0.46 radii, palm-sized; the whole thing (with the tuft) is about 1.0 tall before the plaza scales it */
export const BODY = { rx: 0.5, ry: 0.43, rz: 0.46 };
/** hinge of the right wing (the left is mirrored): on the flank, a little behind the middle */
export const HINGE_POS = { x: 0.42, y: 0.5, z: -0.07 };
export const WING_SIZE = { w: 0.78, h: 0.78 };

export function createMoonBati(o: { wing?: MoonWing; carry?: MoonCarry | 0; /** the real Bluena (a Group of any size; `size` = its diameter) replaces the placeholder sphere */ carried?: { object: THREE.Object3D; size: number } } = {}): MoonBati {
  let wingId: MoonWing = o.wing ?? MOON_WING_DEFAULT;
  let carryId: MoonCarry | 0 = o.carry === undefined ? MOON_CARRY_DEFAULT : o.carry;
  const root = new THREE.Group(); root.name = 'moon-bati';
  const sq = new THREE.Group(); root.add(sq); // the squash group (feet stay on the ground line)
  const own: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };

  // body
  const bodyMat = track(new THREE.MeshLambertMaterial({ map: bodyTexture(), emissive: new THREE.Color(0.12, 0.11, 0.1), emissiveMap: bodyTexture() }));
  const bodyGeo = track(new THREE.SphereGeometry(1, 32, 22));
  const body = new THREE.Mesh(bodyGeo, bodyMat); body.scale.set(BODY.rx, BODY.ry, BODY.rz); body.position.y = BODY.ry + 0.05; sq.add(body);

  // face: a patch of the same ellipsoid (slightly bigger) carrying the regular Bati face; blinks like the planet forms
  const dPhi = (88 * Math.PI) / 180, dTheta = (56 * Math.PI) / 180;
  const faceGeo = track(new THREE.SphereGeometry(1.012, 28, 14, Math.PI / 2 - dPhi / 2, dPhi, Math.PI / 2 - dTheta / 2 + 0.05, dTheta));
  const faceMat = track(new THREE.MeshBasicMaterial({ map: faceTexture('normal'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const face = new THREE.Mesh(faceGeo, faceMat); face.scale.copy(body.scale); face.position.copy(body.position); face.renderOrder = 2; sq.add(face);

  // tuft: two small curls on the crown (pale lavender), and two tiny feet
  const tuftMat = track(new THREE.MeshLambertMaterial({ color: PAL.lav, emissive: new THREE.Color(0.3, 0.28, 0.32) }));
  const top = body.position.y + BODY.ry * 0.94;
  // tuft + feet are baked into ONE mesh (one draw)
  const parts: THREE.BufferGeometry[] = [];
  const bake = (g: THREE.BufferGeometry, m4?: THREE.Matrix4) => { const c = g.clone(); if (m4) c.applyMatrix4(m4); parts.push(c); };
  const curlBake = (pts: [number, number, number][], rad: number) => {
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 14, rad, 8, false); bake(tg); tg.dispose();
    const sg = new THREE.SphereGeometry(rad, 10, 8); bake(sg, new THREE.Matrix4().makeTranslation(...pts[pts.length - 1])); sg.dispose();
  };
  curlBake([[0.02, top - 0.03, 0], [0.0, top + 0.09, 0.0], [-0.07, top + 0.17, 0.01], [-0.15, top + 0.17, 0.01], [-0.18, top + 0.11, 0.01]], 0.055);
  curlBake([[0.04, top - 0.03, 0.01], [0.07, top + 0.07, 0.01], [0.12, top + 0.13, 0.01], [0.18, top + 0.11, 0.0]], 0.042);
  for (const s of [-1, 1]) { const fg = new THREE.SphereGeometry(1, 12, 8); bake(fg, new THREE.Matrix4().compose(new THREE.Vector3(s * 0.2, 0.05, BODY.rz * 0.78), new THREE.Quaternion(), new THREE.Vector3(0.085, 0.05, 0.1))); fg.dispose(); }
  const tuftGeo = track(mergeGeometries(parts, false)!); parts.forEach((g) => g.dispose());
  sq.add(new THREE.Mesh(tuftGeo, tuftMat));

  // wings: one plane (8 x 8 segments) shared by both, hinged at the flanks; the right one as painted, the left mirrored
  const ww = WING_SIZE.w, wh = WING_SIZE.h;
  const wingGeo = track(new THREE.PlaneGeometry(ww, wh, 8, 8));
  // the hinge point of the texture (HINGE px, y down) becomes the plane's origin
  wingGeo.translate(-(HINGE[0] / WING_PX - 0.5) * ww, -(0.5 - HINGE[1] / WING_PX) * wh, 0);
  const basePos = Float32Array.from(wingGeo.attributes.position.array as Float32Array);
  const wingMat = track(new THREE.MeshLambertMaterial({ map: wingTexture(wingId), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, emissive: new THREE.Color(0.3, 0.3, 0.3), emissiveMap: wingTexture(wingId) }));
  const pivots: THREE.Group[] = [], wingMeshes: THREE.Mesh[] = [];
  for (const side of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(side * HINGE_POS.x, HINGE_POS.y, HINGE_POS.z);
    const m = new THREE.Mesh(wingGeo, wingMat); m.scale.x = side; m.frustumCulled = false; pivot.add(m); sq.add(pivot); pivots.push(pivot); wingMeshes.push(m);
  }
  const bendWing = (lag: number) => {
    const p = wingGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = basePos[i * 3], u = Math.max(0, x / ww);
      // a slight cup (tips curl forward) plus the tip lag (the outer part trails the stroke)
      p.setZ(i, basePos[i * 3 + 2] + 0.05 * ww * u * u + lag * ww * u * u);
    }
    p.needsUpdate = true;
  };

  // ---- the carried Bluena: the real model if given, else a placeholder sphere; carried by hug nubs / a ribbon / the back
  const carryRoot = new THREE.Group(); sq.add(carryRoot); // inside the squash/lean group: the box leans with the body
  const cob: THREE.Object3D = o.carried ? o.carried.object : new THREE.Mesh(track(new THREE.SphereGeometry(CARRY_R, 22, 16)), track(new THREE.MeshLambertMaterial({ color: '#9fc4ee', emissive: new THREE.Color(0.25, 0.3, 0.38) })));
  const cobK = o.carried ? (CARRY_R * 2) / Math.max(0.01, o.carried.size) : 1;
  cob.scale.setScalar(cobK); carryRoot.add(cob);
  const nubGeo = track(new THREE.SphereGeometry(1, 12, 9));
  const nubs = [-1, 1].map((sd) => { const n = new THREE.Mesh(nubGeo, tuftMat); n.scale.set(0.075, 0.06, 0.085); n.userData.sd = sd; sq.add(n); return n; });
  const ribbonMat = track(new THREE.MeshLambertMaterial({ color: '#bca8e8', emissive: new THREE.Color(0.3, 0.27, 0.4) }));
  const ribbon = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 1, 0.01)), ribbonMat); ribbon.frustumCulled = false; sq.add(ribbon);
  const knot = new THREE.Mesh(track(new THREE.SphereGeometry(0.035, 8, 6)), ribbonMat); sq.add(knot);
  let pRoll: Pend = { a: 0, v: 0 }, pPitch: Pend = { a: 0, v: 0 };
  const cpos = new THREE.Vector3(), anchor = new THREE.Vector3(0.17, top + 0.12, 0.0), dirV = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const poseCarry = (dt: number) => {
    const pr = state.presented, bob = Math.sin(t * 2.6 + 1), v = carryId;
    cob.visible = !!v; carryRoot.visible = !!v;
    for (const n of nubs) n.visible = false; ribbon.visible = knot.visible = false;
    if (!v) return;
    let rx = 0, rz = 0, sc = 1;
    if (v === 1 || pr > 0.001) {
      // hugged against the belly by two nubs, a gentle bob
      cpos.set(0, 0.25 + 0.02 * bob, 0.58);
      for (const n of nubs) { n.visible = true; n.position.set(n.userData.sd * (CARRY_R * 0.98), 0.27 + 0.02 * bob, 0.52); }
    }
    if (v === 2) {
      // a damped pendulum about the tuft knot: driven by the vertical bob of the flight and by the flight's own sway
      const drive = 5 * Math.sin(t * 2.1 - 0.8) + state.swayX * 14;
      pRoll = stepPendulum(pRoll, drive, Math.min(dt, 0.05)); pPitch = stepPendulum(pPitch, 3 * Math.cos(t * 2.1) + state.swayZ * 14, Math.min(dt, 0.05), 44, 3.6);
      const L = 0.82, phi = 0.42 + pRoll.a;
      cpos.set(anchor.x + L * Math.sin(phi), anchor.y - L * Math.cos(phi), 0.1 + L * Math.sin(pPitch.a));
      rz = -0.5 * pRoll.a; rx = 0.5 * pPitch.a;
      dirV.copy(cpos).sub(anchor); const len = dirV.length();
      ribbon.visible = knot.visible = true; ribbon.position.copy(anchor).addScaledVector(dirV, 0.5); ribbon.scale.set(1, Math.max(0.01, len - CARRY_R * 0.8), 1); ribbon.quaternion.setFromUnitVectors(up, dirV.normalize());
      knot.position.copy(anchor);
      cpos.addScaledVector(dirV, 0); // the box hangs from the ribbon's end
    } else if (v === 3) {
      // balanced on the back between the wings (behind the tuft): a gentle bob and a tiny counter-tilt against the body's lean
      cpos.set(0, 0.88 + 0.025 * bob, -0.3);
      rx = -state.lean * 0.6 + 0.06 * Math.sin(t * 1.7); rz = 0.05 * Math.sin(t * 2.3 + 0.5);
    }
    if (pr > 0.001) { const e = pr * pr * (3 - 2 * pr); cpos.lerp(new THREE.Vector3(0, 1.0, 0.8), e); sc = 1 + 0.8 * e; rx *= 1 - e; rz *= 1 - e; for (const n of nubs) { n.visible = true; n.position.set(n.userData.sd * (CARRY_R * sc * 0.98), cpos.y - 0.03, cpos.z - CARRY_R * sc * 0.3); } if (v !== 1) { ribbon.visible = knot.visible = false; } }
    carryRoot.position.copy(cpos); carryRoot.rotation.set(rx, 0, rz); carryRoot.scale.setScalar(sc);
    if (pr > 0.001) carryRoot.rotation.y = Math.sin(t * 0.8) * 0.4 * pr;
  };
  const state = { flapAmp: 1, lean: 0, presented: 0, swayX: 0, swayZ: 0 };
  let t = 0, blinkT = 0, face2 = 'normal';
  const pose = () => {
    const fl = flapAngle(t, state.flapAmp);
    // as the Jupiter flank wings: rotation (-0.2, 0.35 + fl, 0.25) for the right, mirrored for the left
    pivots[0].rotation.set(-0.2, 0.35 + fl, 0.25); pivots[1].rotation.set(-0.2, -(0.35 + fl), -0.25);
    bendWing(tipLag(t, state.flapAmp));
  };
  const tick = (dt: number) => {
    t += dt; blinkT += dt;
    const k = Math.sin(t * SQUASH_RATE);
    sq.scale.set(1 + 0.03 * k, 1 - 0.04 * k, 1 + 0.03 * k);
    sq.rotation.x = state.lean;
    const blink = blinkT % 3.2 < 0.13, want = blink ? 'sleepy' : 'normal';
    if (want !== face2) { face2 = want; faceMat.map = faceTexture(want); faceMat.needsUpdate = true; }
    pose(); poseCarry(dt);
  };
  pose(); poseCarry(0);

  const setWing = (w: MoonWing) => { wingId = w; const tex = wingTexture(w); wingMat.map = tex; wingMat.emissiveMap = tex; wingMat.needsUpdate = true; };
  const stats = () => {
    let meshes = 0, tris = 0;
    root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { meshes++; const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
    return { meshes, tris: Math.round(tris) };
  };
  return { root, state, setWing, wing: () => wingId, setCarry: (c) => { carryId = c; poseCarry(0); }, carry: () => carryId, carryPos: () => cpos.clone(), stats, tick, dispose: () => { root.removeFromParent(); own.forEach((x) => x.dispose()); } };
}
