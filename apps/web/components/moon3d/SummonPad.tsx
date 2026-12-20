import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bendY } from '@/components/meadow/look';
import { ease } from '@/lib/moon3d/stateMachine';
import {
  PAD, aliveIndices, carousel, centreOf, dragBy, dragStart, goBy, goTo, holoSlot, maxHolo, reduceSummon, release, stepCarousel, summonTimes, swipeable,
  type Carousel, type PadVariant, type PickerMode, type SummonEntry, type SummonEvent, type SummonPhase,
} from '@/lib/moon3d/summon';
import { canvasTex, rng, toonMat } from './paint';

/**
 * THE SUMMON PAD, the 3D part (the logic is lib/moon3d/summon.ts, the DOM names / unread crescents / よぶ button are SummonPicker.tsx).
 *   - the stone: ONE merged mesh (a moon-stone dish / a small pedestal / a cloud-puff base, 3 designs ?pad=1|2|3), vertex colours + one painted stone texture, toon-lit like the sofa
 *   - the vision: ONE instanced mesh of flat translucent brush marks drawn by a small shader (no texture, no glow): concentric ring bands (brush-edged, broken, slowly turning),
 *     vertical dry-brush strokes, drifting dabs, a spinning painted crescent card (design 2); while the picker is open a wider set of ring bands opens under the holograms;
 *     while summoning: a rising column of strokes, expanding ring marks and dabs (and the reverse when the friend sinks back)
 *   - the holograms: ONE instanced mesh of upright cards of the friends' chibi pictures (public/lab/chibi2d/<id>-t.webp in one 4 x 4 atlas, filled lazily), shaded flat as a hologram
 *     (pale lavender-blue tint, slowly moving flat horizontal bands, thin silver outline, stepped flicker) and SOLIDIFYING to the real colours when called
 *   Pad draws: 2 + the holograms' 1 = 3 (the summoned friend's own brush strokes are the world's existing lift draws). No glow / bloom anywhere. Light mode: static, 3 holograms.
 */
export type PadLabel = { id: string; x: number; y: number; hpx: number; a: number; c: number };
export type PadEvent =
  | { type: 'open' } | { type: 'closed' }
  | { type: 'alive'; entries: SummonEntry[] }
  | { type: 'labels'; list: PadLabel[] }
  | { type: 'centre'; entry: SummonEntry | null }
  | { type: 'confirm'; entry: SummonEntry }
  | { type: 'rise'; entry: SummonEntry }
  | { type: 'arrived'; entry: SummonEntry }
  | { type: 'more' };
export type PadOpts = {
  variant: PadVariant; light: boolean; reduced: boolean; picker: PickerMode;
  scene: THREE.Scene; cam: THREE.PerspectiveCamera;
  /** a whole friend's height, avatar heights */
  figH: number;
  /** a point as the bend draws it, in canvas pixels (world.ts screenB) and the pixels per avatar height at that point */
  screen: (x: number, y: number, z: number) => { x: number; y: number; z: number };
  pxAt: (x: number, y: number, z: number) => number;
  onEvent: (e: PadEvent) => void;
};
/** where a stone's top is (the friend's feet stand here) */
export const TOP: Record<PadVariant, number> = { 1: 0.2, 2: 0.2, 3: 0.3 };
const R = PAD.r;

// ---- the stone ---------------------------------------------------------------------------------------------------------------------------------------
function stoneTex(): THREE.CanvasTexture {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e6e1ef'; g.fillRect(0, 0, w, h);
    const r = rng(41);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = r() < 0.45 ? '#cfc8e0' : r() < 0.6 ? '#f7f3fb' : '#d9d3e8';
      g.globalAlpha = 0.25 + r() * 0.35;
      g.beginPath(); g.ellipse(r() * w, r() * h, 4 + r() * 18, 2 + r() * 7, r() * 3, 0, 6.3); g.fill();
    }
    g.globalAlpha = 1;
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function paintVerts(g: THREE.BufferGeometry, c: THREE.Color, jitter = 0, seed = 1) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3), r = rng(seed);
  for (let i = 0; i < n; i++) { const j = 1 + (r() - 0.5) * jitter; a[i * 3] = c.r * j; a[i * 3 + 1] = c.g * j; a[i * 3 + 2] = c.b * j; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function runeRing(radius: number, y: number, n: number, seed: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.08;
    const len = 0.08 + r() * 0.1, wid = 0.022 + r() * 0.02;
    const radial = r() < 0.55;
    const b = new THREE.BoxGeometry(wid, 0.012, len);
    b.rotateY(radial ? -a : -a + Math.PI / 2);
    b.translate(Math.cos(a) * radius, y, Math.sin(a) * radius);
    out.push(paintVerts(b, new THREE.Color(0.34, 0.3, 0.58), 0.12, seed + i));
  }
  return out;
}
function buildStone(v: PadVariant): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const white = new THREE.Color(0.97, 0.88, 0.76); // warm moon-stone cream: it must read against the pale lavender quilt
  const lathe = (pts: [number, number][], seg = 30) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  if (v === 1) {
    // a low moon-stone dish: rolled rim, a shallow hollow, painted runes on the rim
    parts.push(paintVerts(lathe([[0, 0.0], [R, 0.0], [R * 1.02, 0.07], [R * 0.98, 0.15], [R * 0.9, 0.2], [R * 0.74, 0.185], [R * 0.5, 0.15], [0, 0.14]]), white, 0.06, 3));
    parts.push(...runeRing(R * 0.82, 0.206, 16, 7));
    parts.push(...runeRing(R * 0.58, 0.162, 8, 19));
  } else if (v === 2) {
    // a small pedestal: a flat base disc, a tapering column, a cup on top
    parts.push(paintVerts(lathe([[0, 0], [R * 0.78, 0], [R * 0.8, 0.07], [R * 0.7, 0.12], [R * 0.2, 0.16], [0, 0.16]]), white, 0.06, 4));
    parts.push(paintVerts(lathe([[0, 0.1], [0.2, 0.12], [0.15, 0.3], [0.13, 0.44], [0.24, 0.56], [0.26, 0.62], [0.17, 0.6], [0, 0.6]], 20), white, 0.05, 5));
    parts.push(...runeRing(R * 0.58, 0.128, 12, 11));
  } else {
    // a cloud-puff base: a ring of flat puffs and a higher one in the middle
    const r = rng(23);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + r() * 0.2, rad = R * (0.62 + r() * 0.12), s = 0.26 + r() * 0.1;
      const g = new THREE.SphereGeometry(s, 10, 7); g.scale(1.25, 0.62, 1.25); g.translate(Math.cos(a) * rad, 0.12 + r() * 0.04, Math.sin(a) * rad);
      parts.push(paintVerts(g, new THREE.Color(1, 0.88, 0.84), 0.08, 30 + i));
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4, rad = R * 0.28 * (i % 2 ? 1 : 0.4), s = 0.3 + r() * 0.08;
      const g = new THREE.SphereGeometry(s, 10, 7); g.scale(1.2, 0.55, 1.2); g.translate(Math.cos(a) * rad, 0.2 + (i % 2) * 0.03, Math.sin(a) * rad);
      parts.push(paintVerts(g, new THREE.Color(1, 0.93, 0.9), 0.05, 50 + i));
    }
    parts.push(paintVerts(new THREE.CylinderGeometry(R * 0.7, R * 0.7, 0.1, 18), new THREE.Color(0.95, 0.8, 0.78), 0.05, 9));
  }
  const geo = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return geo;
}

// ---- the vision (flat brush marks, one instanced draw) ----------------------------------------------------------------------------------------------------------
const VIS_VERT = `
attribute vec4 aP;
attribute vec4 aQ;
attribute vec4 aR;
uniform float uTime, uOpen, uIdle, uSum;
varying vec2 vUv;
varying float vA, vType, vSeed, vInner;
void main() {
  float type = aP.w, g = aQ.w, seed = aR.x;
  vec3 c = (modelMatrix * vec4(aP.xyz, 1.0)).xyz;
  vec2 p = position.xy;
  float A = 1.0;
  vec3 wp = c;
  vUv = p + 0.5; vType = type; vSeed = seed; vInner = aQ.y;
  if (type < 0.5) {
    float Rr = aQ.x, rot = aQ.z + uTime * aR.y;
    if (g > 1.5) { Rr *= 0.25 + 0.9 * uSum * (0.6 + 0.5 * aR.z); A = (1.0 - uSum) * smoothstep(0.0, 0.12, uSum); }
    else if (g > 0.5) { Rr *= 0.55 + 0.45 * uOpen; A = uOpen; }
    else A = uIdle * (1.0 - 0.85 * uOpen);
    vec2 q = p * 2.0 * Rr; float cr = cos(rot), sr = sin(rot);
    q = vec2(q.x * cr - q.y * sr, q.x * sr + q.y * cr);
    wp = c + vec3(q.x, 0.0, q.y);
    vA = A * aR.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  } else if (type < 1.5) {
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    float w = aQ.x, h = aQ.y;
    if (g > 1.5) { float t = clamp(uSum * 1.25 - aR.z * 0.25, 0.0, 1.0); A = sin(3.14159 * t); c.y += t * 0.5 * h - 0.15; h *= 0.4 + 0.6 * t; }
    else { float cyc = fract(uTime * aR.y + seed); A = sin(3.14159 * cyc) * uIdle * (1.0 - 0.9 * uOpen); c.y += cyc * 0.35 * h; }
    wp = c + right * (p.x * w) + vec3(0.0, (p.y + 0.5) * h, 0.0);
    vA = A * aR.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  } else if (type < 2.5) {
    float sz = aQ.x, t, ang, rad;
    if (g > 1.5) { t = clamp(uSum * 1.1 - aR.z * 0.2, 0.0, 1.0); ang = seed * 6.2832 + t * 1.4; rad = aQ.y * (0.3 + 0.9 * t); c += vec3(cos(ang) * rad, t * aR.y * 1.7, sin(ang) * rad); A = sin(3.14159 * t); }
    else { t = fract(uTime * aR.y + seed); ang = seed * 6.2832 + t * 1.4; rad = aQ.y * (0.5 + 0.5 * t); c += vec3(cos(ang) * rad, t * 0.9, sin(ang) * rad); A = sin(3.14159 * t) * uIdle * (1.0 - 0.8 * uOpen); }
    float rot = seed * 37.0 + uTime * 0.4, asp = 0.7 + 0.8 * fract(seed * 11.7);
    vec2 q = p * vec2(asp, 1.0) * sz; float cr = cos(rot), sr = sin(rot);
    q = vec2(q.x * cr - q.y * sr, q.x * sr + q.y * cr);
    vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += q;
    vA = A * aR.w;
    gl_Position = projectionMatrix * mv;
  } else {
    float a = uTime * 0.9;
    c.y += sin(uTime * 1.3) * 0.04;
    wp = c + vec3(cos(a) * p.x * aQ.x, p.y * aQ.x, sin(a) * p.x * aQ.x);
    vA = uIdle * (1.0 - 0.92 * uOpen) * aR.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
}`;
const VIS_FRAG = `
varying vec2 vUv;
varying float vA, vType, vSeed, vInner;
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float vn(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h11(i), h11(i + 1.0), f); }
void main() {
  if (vA < 0.01) discard;
  vec2 q = vUv * 2.0 - 1.0;
  float c = 0.0;
  if (vType < 0.5) {
    float r = length(q), ang = atan(q.y, q.x);
    float n = vn(ang * 7.0 + vSeed * 40.0 + 20.0) * 0.045 + vn(ang * 23.0 + vSeed * 9.0 + 20.0) * 0.02;
    float band = smoothstep(vInner + n - 0.035, vInner + n, r) * (1.0 - smoothstep(0.96 + n - 0.04, 0.96 + n, r));
    float gap = smoothstep(0.2, 0.34, vn(ang * 1.7 + vSeed * 13.0 + 20.0));
    float bristle = smoothstep(0.18, 0.4, vn(r * 70.0 + vSeed * 5.0));
    c = band * gap * mix(0.55, 1.0, bristle);
  } else if (vType < 1.5) {
    float x = vUv.x, y = vUv.y;
    float lines = smoothstep(0.28, 0.55, vn(x * 20.0 + vSeed * 30.0));
    float taper = 1.0 - pow(abs(q.x), 1.6);
    float fade = smoothstep(0.0, 0.18, y) * (1.0 - smoothstep(0.5, 1.0, y + (vn(x * 9.0 + vSeed * 7.0) - 0.5) * 0.3));
    c = lines * taper * fade * 1.1;
  } else if (vType < 2.5) {
    float ang = atan(q.y, q.x);
    float d = length(q * vec2(1.0, 1.25)) + (vn(ang * 3.0 + vSeed * 50.0 + 20.0) - 0.5) * 0.3;
    c = (1.0 - smoothstep(0.5, 0.86, d)) * mix(0.55, 1.0, smoothstep(0.2, 0.5, vn(vUv.x * 14.0 + vSeed * 33.0)));
  } else {
    float a = length(q), b = length(q - vec2(0.42, 0.12));
    float ang = atan(q.y, q.x);
    float n = (vn(ang * 5.0 + 23.0) - 0.5) * 0.06;
    float disc = 1.0 - smoothstep(0.88 + n - 0.04, 0.88 + n, a);
    float bite = smoothstep(0.74 - 0.03, 0.74, b);
    c = disc * bite * 0.95;
  }
  float a = smoothstep(0.2, 0.38, c) * vA;
  if (a < 0.01) discard;
  vec3 rim = vec3(0.42, 0.38, 0.7), body = mix(vec3(0.99, 0.99, 1.0), vec3(0.84, 0.87, 0.98), fract(vSeed * 7.1) * 0.6);
  gl_FragColor = vec4(mix(rim, body, smoothstep(0.5, 0.86, c)), a);
  #include <colorspace_fragment>
}`;

// ---- the holograms (one instanced draw) ------------------------------------------------------------------------------------------------------------
const HOLO_N = 6;
const CELL_W = 256, CELL_H = 384, COLS = 4, ROWS = 4;
const HOLO_VERT = `
attribute vec4 aA; // x, z (pad local), height, alpha
attribute vec4 aB; // atlas cell, solid 0..1, tilt, seed
uniform float uTime, uBase;
varying vec2 vUv;
varying float vH, vAlpha, vSolid, vSeed;
void main() {
  vec3 base = (modelMatrix * vec4(aA.x, uBase, aA.y, 1.0)).xyz;
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  float ct = cos(aB.z), st = sin(aB.z);
  vec3 fwd = vec3(-right.z, 0.0, right.x);
  right = right * ct + fwd * st;
  float h = aA.z, w = h * 0.6667;
  float bh = 1.0 + 0.012 * sin(uTime * 1.7 + aB.w * 20.0);
  vec3 wp = base + right * (position.x * w) + vec3(0.0, (position.y + 0.5) * h * bh, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  float cx = mod(aB.x, ${COLS}.0), cy = floor(aB.x / ${COLS}.0);
  float u = position.x + 0.5, v = position.y + 0.5;
  vUv = vec2((cx + u) / ${COLS}.0, 1.0 - (cy + 1.0 - v) / ${ROWS}.0);
  vH = v; vAlpha = aA.w; vSolid = aB.y; vSeed = aB.w;
}`;
const HOLO_FRAG = `
uniform sampler2D uMap;
uniform float uTime, uStripes;
varying vec2 vUv;
varying float vH, vAlpha, vSolid, vSeed;
void main() {
  if (vAlpha < 0.01) discard;
  vec4 t = texture2D(uMap, vUv);
  vec2 px = vec2(1.0 / ${CELL_W * COLS}.0, 1.0 / ${CELL_H * ROWS}.0) * 2.2;
  float an = min(min(texture2D(uMap, vUv + vec2(px.x, 0.0)).a, texture2D(uMap, vUv - vec2(px.x, 0.0)).a), min(texture2D(uMap, vUv + vec2(0.0, px.y)).a, texture2D(uMap, vUv - vec2(0.0, px.y)).a));
  float edge = clamp(t.a - an, 0.0, 1.0);
  float lum = dot(t.rgb, vec3(0.3, 0.55, 0.15));
  float bands = step(0.5, fract(vH * 17.0 - uTime * 0.28 * uStripes + vSeed * 3.0));
  float flick = 1.0 - 0.14 * step(0.9, fract(sin(floor(uTime * 7.0 * uStripes) + vSeed * 91.0) * 43758.5));
  vec3 holo = vec3(0.30, 0.38, 0.92) * (0.55 + 0.85 * lum);
  holo *= mix(0.8, 1.04, bands);
  holo = mix(holo, vec3(0.93, 0.95, 1.0), edge * 0.95);
  float holoA = mix(0.68, 0.95, bands) * flick;
  vec3 col = mix(holo, t.rgb, vSolid);
  float a = mix(max(t.a * holoA, edge * 0.85), t.a, vSolid) * vAlpha;
  a *= smoothstep(0.0, 0.06, vH);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;
const CHIBI = (fig: string) => `/lab/chibi2d/${fig}-t.webp`;

export function createSummonPad(o: PadOpts) {
  const group = new THREE.Group();
  group.name = 'summon-pad';
  const top = TOP[o.variant];
  const times = summonTimes(o.light, o.reduced);
  // stone
  const stoneMap = stoneTex();
  const stoneMat = toonMat({ map: stoneMap, vertexColors: true });
  const stoneGeo = buildStone(o.variant);
  const stone = new THREE.Mesh(stoneGeo, stoneMat);
  group.add(stone);
  // vision
  const uni = { uTime: { value: 1.3 }, uOpen: { value: 0 }, uIdle: { value: 1 }, uSum: { value: 0 } };
  const inst: number[][] = []; // [aP x4, aQ x4, aR x4]
  const rr = rng(77);
  const add = (type: number, x: number, y: number, z: number, w: number, h: number, rot: number, g: number, seed: number, speed: number, p1: number, p2: number) => inst.push([x, y, z, type, w, h, rot, g, seed, speed, p1, p2]);
  const idleDabs = (n: number, spread: number) => { for (let i = 0; i < n; i++) add(2, 0, top + 0.05, 0, 0.07 + rr() * 0.08, spread * (0.5 + rr() * 0.8), 0, 0, rr(), 0.1 + rr() * 0.12, 0, 0.8); };
  if (o.variant === 1) {
    // the hologram table: a stack of concentric flat ring bands, each turning at its own pace
    [0.82, 0.68, 0.54, 0.4, 0.27].forEach((r, i) => add(0, 0, top + 0.14 + i * 0.075, 0, r, 0.78 - i * 0.03, rr() * 6, 0, rr(), (i % 2 ? -1 : 1) * (0.18 + i * 0.05), 0, 0.5));
    idleDabs(o.light ? 5 : 9, 0.5);
    for (let i = 0; i < 4; i++) add(1, (rr() - 0.5) * 0.2, top + 0.2, (rr() - 0.5) * 0.2, 0.08 + rr() * 0.05, 0.5 + rr() * 0.4, 0, 0, rr(), 0.12 + rr() * 0.08, 0, 0.45);
  } else if (o.variant === 2) {
    // the floating painted crescent disc, spinning over the pedestal, with two faint rings round its cup
    add(3, 0, top + 0.9, 0, 0.55, 0, 0, 0, 0.3, 0, 0, 0.95);
    [0.46, 0.33].forEach((r, i) => add(0, 0, top + 0.5 + i * 0.1, 0, r, 0.8, rr() * 6, 0, rr(), (i ? -1 : 1) * 0.3, 0, 0.4));
    idleDabs(o.light ? 5 : 9, 0.4);
  } else {
    // a column of vertical dry-brush strokes rising out of the cloud
    for (let i = 0; i < (o.light ? 8 : 14); i++) add(1, (rr() - 0.5) * 0.42, top - 0.02, (rr() - 0.5) * 0.42, 0.1 + rr() * 0.1, 0.7 + rr() * 0.7, 0, 0, rr(), 0.1 + rr() * 0.1, 0, 0.8);
    [0.7, 0.5].forEach((r, i) => add(0, 0, top + 0.05 + i * 0.12, 0, r, 0.82, rr() * 6, 0, rr(), (i ? -1 : 1) * 0.22, 0, 0.35));
    idleDabs(o.light ? 5 : 9, 0.45);
  }
  // the opened vision: ring bands under the holograms
  [2.3, 1.85, 1.45, 1.12].forEach((r, i) => add(0, 0, top + 0.02 + i * 0.012, 0, r, 0.86 - i * 0.02, rr() * 6, 1, rr(), (i % 2 ? -1 : 1) * (0.1 + i * 0.04), 0, 0.5));
  // the summon: a column of strokes, expanding ring marks, dabs (the figure is about 1.26 tall)
  for (let i = 0; i < (o.light ? 9 : 16); i++) add(1, (rr() - 0.5) * 0.7, top - 0.05, (rr() - 0.5) * 0.7, 0.12 + rr() * 0.12, 1.0 + rr() * 0.7, 0, 2, rr(), 0, rr(), 0.95);
  for (let i = 0; i < 4; i++) add(0, 0, top + 0.03 + i * 0.01, 0, 1.0 + i * 0.12, 0.7 + i * 0.05, rr() * 6, 2, rr(), (i % 2 ? -1 : 1) * 0.6, rr(), 0.8);
  for (let i = 0; i < (o.light ? 10 : 22); i++) add(2, 0, top + 0.02, 0, 0.07 + rr() * 0.1, 0.2 + rr() * 0.7, 0, 2, rr(), 0.5 + rr() * 0.7, rr(), 0.9);
  const N = inst.length;
  const quad = new THREE.PlaneGeometry(1, 1);
  const vg = new THREE.InstancedBufferGeometry();
  vg.index = quad.index; vg.setAttribute('position', quad.attributes.position);
  const P = new Float32Array(N * 4), Q = new Float32Array(N * 4), Rr = new Float32Array(N * 4);
  inst.forEach((a, i) => { for (let k = 0; k < 4; k++) { P[i * 4 + k] = a[k]; Q[i * 4 + k] = a[4 + k]; Rr[i * 4 + k] = a[8 + k]; } });
  vg.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4));
  vg.setAttribute('aQ', new THREE.InstancedBufferAttribute(Q, 4));
  vg.setAttribute('aR', new THREE.InstancedBufferAttribute(Rr, 4));
  vg.instanceCount = N;
  const visMat = new THREE.ShaderMaterial({ vertexShader: VIS_VERT, fragmentShader: VIS_FRAG, uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const vis = new THREE.Mesh(vg, visMat);
  vis.frustumCulled = false; vis.renderOrder = 5;
  group.add(vis);
  // holograms
  const atlasCv = document.createElement('canvas');
  atlasCv.width = CELL_W * COLS; atlasCv.height = CELL_H * ROWS;
  const ag = atlasCv.getContext('2d')!;
  const atlas = new THREE.CanvasTexture(atlasCv);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.generateMipmaps = false; atlas.minFilter = THREE.LinearFilter;
  const cells = new Map<string, number>();
  const painted = new Set<number>();
  const loadImg = (src: string) => new Promise<HTMLImageElement | null>((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const cellOf = (e: SummonEntry): number => {
    const key = e.kind === 'group' ? `g:${e.id}` : e.fig;
    let c = cells.get(key);
    if (c != null) return painted.has(c) ? c : -1;
    c = cells.size % (COLS * ROWS);
    cells.set(key, c);
    const cc = c;
    const x0 = (cc % COLS) * CELL_W, y0 = Math.floor(cc / COLS) * CELL_H;
    void (async () => {
      ag.clearRect(x0, y0, CELL_W, CELL_H);
      const draw = (im: HTMLImageElement, dx: number, dy: number, dw: number, dh: number) => { ag.drawImage(im, x0 + dx, y0 + dy, dw, dh); };
      if (e.kind === 'group') {
        const ms = e.members?.length ? e.members : ['e01', 'e02', 'e05'];
        const ims = await Promise.all(ms.slice(0, 3).map((m) => loadImg(CHIBI(m))));
        const pos = [[70, 30, 0.62], [4, 120, 0.64], [124, 120, 0.64]];
        ims.forEach((im, i) => { if (im) { const s = pos[i % 3][2]; draw(im, pos[i % 3][0], pos[i % 3][1], CELL_W * s, CELL_H * s); } });
      } else if (e.kind === 'bati') {
        // Bati is the winged Moon now: painted here as a small flat crescent-moon with two little wings (the 2D picture of the new Bati replaces this when it exists)
        const cx = x0 + CELL_W / 2, cy = y0 + CELL_H * 0.62;
        ag.save(); ag.translate(cx, cy + 22); ag.scale(1.2, 1.2); ag.translate(-cx, -cy);
        const wing = (sx: number) => { ag.save(); ag.translate(cx + sx * 64, cy - 22); ag.rotate(sx * -0.5); ag.fillStyle = '#fbe7f0'; ag.strokeStyle = '#c9a3c0'; ag.lineWidth = 3; ag.beginPath(); ag.ellipse(0, 0, 22, 54, 0, 0, 6.3); ag.fill(); ag.stroke(); ag.fillStyle = '#ffffffaa'; ag.beginPath(); ag.ellipse(sx * 3, -10, 10, 30, 0, 0, 6.3); ag.fill(); ag.restore(); };
        wing(-1); wing(1);
        ag.fillStyle = '#f7e3b0'; ag.strokeStyle = '#c9a86a'; ag.lineWidth = 4;
        ag.beginPath(); ag.arc(cx, cy, 70, 0, 6.3); ag.fill(); ag.stroke();
        ag.fillStyle = '#e9cd8a'; ag.beginPath(); ag.arc(cx + 26, cy - 14, 54, 0, 6.3); ag.fill();
        ag.fillStyle = '#6b4a2e'; ag.beginPath(); ag.arc(cx - 26, cy - 4, 5, 0, 6.3); ag.arc(cx + 8, cy - 4, 5, 0, 6.3); ag.fill();
        ag.strokeStyle = '#6b4a2e'; ag.lineWidth = 3; ag.beginPath(); ag.arc(cx - 9, cy + 6, 9, 0.2, 2.9); ag.stroke();
        ag.fillStyle = '#f4a8a8aa'; ag.beginPath(); ag.arc(cx - 38, cy + 8, 7, 0, 6.3); ag.arc(cx + 20, cy + 8, 7, 0, 6.3); ag.fill();
        ag.restore();
      } else {
        const im = await loadImg(CHIBI(e.fig));
        if (im) draw(im, 0, 0, CELL_W, CELL_H);
      }
      painted.add(cc); atlas.needsUpdate = true;
    })();
    return -1;
  };
  const hg = new THREE.InstancedBufferGeometry();
  const hq = new THREE.PlaneGeometry(1, 1);
  hg.index = hq.index; hg.setAttribute('position', hq.attributes.position);
  const HA = new Float32Array(HOLO_N * 4), HB = new Float32Array(HOLO_N * 4);
  const haA = new THREE.InstancedBufferAttribute(HA, 4), haB = new THREE.InstancedBufferAttribute(HB, 4);
  hg.setAttribute('aA', haA); hg.setAttribute('aB', haB); hg.instanceCount = HOLO_N;
  const hu = { uMap: { value: atlas }, uTime: uni.uTime, uStripes: { value: o.light || o.reduced ? 0 : 1 }, uBase: { value: top + 0.08 } };
  const holoMat = new THREE.ShaderMaterial({ vertexShader: HOLO_VERT, fragmentShader: HOLO_FRAG, uniforms: hu, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const holo = new THREE.Mesh(hg, holoMat);
  holo.frustumCulled = false; holo.renderOrder = 6;
  group.add(holo);
  o.scene.add(group);

  // ---- state ----
  let phase: SummonPhase = 'closed';
  let entries: SummonEntry[] = [];
  let hasNext = false;
  let car: Carousel = carousel(0);
  let openK = 0, phaseT = 0, sumK = 0;
  let confirmed: SummonEntry | null = null;
  let confirmedIdx = -1;
  let lastCentre = '', lastAlive = '', asked = false;
  const ownsHolo = o.picker === 'holo';
  const labels: PadLabel[] = [];
  const emit = o.onEvent;
  const dispatch = (e: SummonEvent) => { const n = reduceSummon(phase, e); if (n !== phase) { phase = n; phaseT = 0; return true; } return false; };
  const cap = maxHolo(o.light);
  /** the arc is narrower on a portrait screen (a phone) so the side holograms stay on it */
  const spread = () => Math.min(1, Math.max(0.5, o.cam.aspect / 1.35));
  const preloadAll = (list: SummonEntry[]) => { for (const e of list.slice(0, 14)) cellOf(e); };

  function open(): boolean {
    if (!dispatch({ type: 'open' })) return false;
    preloadAll(entries);
    emit({ type: 'open' });
    return true;
  }
  function close(): boolean {
    if (!dispatch({ type: 'close' })) return false;
    emit({ type: 'closed' });
    return true;
  }
  /** confirm the middle one (holo) or the given entry (faces picker) */
  function confirm(e?: SummonEntry): boolean {
    const en = e ?? entries[centreOf(car)];
    if (!en || phase !== 'open') return false;
    if (!dispatch({ type: 'confirm' })) return false;
    confirmed = en; confirmedIdx = Math.max(0, entries.findIndex((x) => x.id === en.id && x.kind === en.kind));
    car = goTo(car, confirmedIdx);
    emit({ type: 'confirm', entry: en });
    return true;
  }
  /** the chat was left (or could not start): the figure sinks back */
  function leftChat() { dispatch({ type: 'leftChat' }); }
  function setEntries(list: SummonEntry[], next: boolean) {
    const id = entries[centreOf(car)]?.id;
    const keep = id ? list.findIndex((e) => e.id === id) : -1;
    entries = list; hasNext = next; asked = false;
    car = { ...car, n: list.length, pos: keep >= 0 ? keep + (car.pos - Math.round(car.pos)) : Math.min(car.pos, Math.max(0, list.length - 1)), target: null };
    if (phase !== 'closed') preloadAll(list);
  }

  // ---- pointer (the world forwards presses while the picker is open) ----
  let drag: { x: number; y: number; t: number; lx: number; lt: number; v: number; moved: boolean; id: number } | null = null;
  const pxPerItem = () => {
    const a = o.screen(PAD.x, top, PAD.z), b = o.screen(PAD.x + holoSlot(1).x * spread(), top, PAD.z + holoSlot(1).z);
    return Math.max(70, Math.abs(b.x - a.x));
  };
  /** the holograms on screen: for hit tests (feet point, height in px) */
  function holoRects() {
    const out: { i: number; x: number; y: number; h: number; w: number; off: number }[] = [];
    for (const i of aliveIndices(car.pos, car.n, cap)) {
      const off = i - car.pos, s = holoSlot(off);
      const wx = PAD.x + s.x * spread(), wz = PAD.z + s.z, wy = top + 0.08;
      const sc = o.screen(wx, wy, wz), px = o.pxAt(wx, wy, wz);
      const h = o.figH * s.scale * px;
      out.push({ i, x: sc.x, y: sc.y, h, w: h * 0.62, off });
    }
    return out;
  }
  function pointer(type: 'down' | 'move' | 'up', x: number, y: number, id: number, ts: number): boolean {
    if (phase === 'closed') return false;
    if (type === 'down') { drag = { x, y, t: ts, lx: x, lt: ts, v: 0, moved: false, id }; if (swipeable(phase) && ownsHolo) car = dragStart(car); return true; }
    const d = drag;
    if (!d || d.id !== id) return true;
    if (type === 'move') {
      if (Math.hypot(x - d.x, y - d.y) > 12) d.moved = true;
      if (d.moved && swipeable(phase) && ownsHolo) {
        const dt = Math.max(1, ts - d.lt), ipx = 1 / pxPerItem();
        car = dragBy(car, (x - d.lx) * ipx);
        d.v = d.v * 0.6 + (((x - d.lx) * ipx) / (dt / 1000)) * 0.4;
        d.lx = x; d.lt = ts;
      }
      return true;
    }
    drag = null;
    if (!d.moved) {
      // a tap
      if (swipeable(phase) && ownsHolo) {
        car = { ...car, dragging: false };
        let hitI = -1, best = 1e9;
        for (const r of holoRects()) { const dx = Math.abs(x - r.x), dy = y - (r.y - r.h * 0.5); if (dx < r.w * 0.6 && Math.abs(dy) < r.h * 0.6 && Math.abs(r.off) < best) { best = Math.abs(r.off); hitI = r.i; } }
        if (hitI >= 0) { if (hitI === centreOf(car)) confirm(); else car = goTo(car, hitI); }
        else close();
      } else if (swipeable(phase)) close();
    } else if (swipeable(phase) && ownsHolo) car = release(car, d.v);
    return true;
  }
  const onKey = (e: KeyboardEvent) => {
    if (phase !== 'open' || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'ArrowRight' && ownsHolo) { car = goBy(car, 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' && ownsHolo) { car = goBy(car, -1); e.preventDefault(); }
    else if ((e.key === 'Enter' || e.key === ' ') && ownsHolo) { confirm(); e.preventDefault(); }
    else if (e.key === 'Escape') close();
  };
  window.addEventListener('keydown', onKey);

  /** a screen press on the closed pad (the stone and a little round it) */
  function hit(sx: number, sy: number): boolean {
    const c = o.screen(PAD.x, top, PAD.z), px = o.pxAt(PAD.x, top, PAD.z);
    if (c.z >= 1) return false;
    return Math.hypot(sx - c.x, (sy - c.y) * 1.25) < Math.max(34, PAD.r * 1.3 * px);
  }

  // ---- the frame ----
  let clock = 0;
  const setHolo = (j: number, x: number, z: number, h: number, a: number, cell: number, solid: number, tilt: number, seed: number) => {
    HA[j * 4] = x; HA[j * 4 + 1] = z; HA[j * 4 + 2] = h; HA[j * 4 + 3] = a;
    HB[j * 4] = cell; HB[j * 4 + 1] = solid; HB[j * 4 + 2] = tilt; HB[j * 4 + 3] = seed;
  };
  function tick(dt: number, t: number) {
    clock = t;
    group.position.set(PAD.x, bendY(PAD.x, PAD.z), PAD.z);
    phaseT += dt;
    const frozenT = o.light || o.reduced;
    uni.uTime.value = frozenT ? 1.3 : t;
    hu.uStripes.value = frozenT ? 0 : 1;
    // the open amount: up while the picker is up (and through the summon), down after closing
    const want = phase === 'closed' ? 0 : 1;
    const rate = dt / Math.max(0.001, times.open || 0.001);
    openK = times.open === 0 ? want : openK + Math.sign(want - openK) * Math.min(Math.abs(want - openK), rate);
    uni.uOpen.value = ease(openK);
    // phases
    if (phase === 'solidify' && phaseT >= times.solidify) { dispatch({ type: 'solidified' }); if (confirmed) emit({ type: 'rise', entry: confirmed }); }
    if (phase === 'rising' && phaseT >= times.rise) { dispatch({ type: 'risen' }); if (confirmed) emit({ type: 'arrived', entry: confirmed }); }
    if (phase === 'sinking' && phaseT >= times.sink) { dispatch({ type: 'sunk' }); confirmed = null; confirmedIdx = -1; emit({ type: 'closed' }); }
    const solidP = phase === 'solidify' ? (times.solidify ? Math.min(1, phaseT / times.solidify) : 1) : phase === 'open' || phase === 'closed' ? 0 : 1;
    const riseP = phase === 'solidify' ? 0 : phase === 'rising' ? (times.rise ? Math.min(1, phaseT / times.rise) : 1) : phase === 'chat' ? 1 : phase === 'sinking' ? 1 - (times.sink ? Math.min(1, phaseT / times.sink) : 1) : 0;
    sumK = phase === 'rising' || phase === 'sinking' || phase === 'chat' ? riseP : 0;
    uni.uSum.value = sumK;
    // carousel
    car = stepCarousel(car, dt);
    const centre = entries[centreOf(car)] ?? null;
    if (phase === 'open' && centre) {
      const key = centre.kind + centre.id;
      if (key !== lastCentre) { lastCentre = key; emit({ type: 'centre', entry: centre }); }
      if (!asked && hasNext && centreOf(car) >= car.n - 5) { asked = true; emit({ type: 'more' }); }
    }
    // holograms
    const ok = ease(openK);
    labels.length = 0;
    const aliveEntries: SummonEntry[] = [];
    let j = 0;
    if (ownsHolo && ok > 0.01 && car.n > 0) {
      const sinkAt = (1 - ok) * 0.55;
      for (const i of aliveIndices(car.pos, car.n, cap)) {
        if (j >= HOLO_N) break;
        const e = entries[i];
        const off = i - car.pos, s = holoSlot(off);
        const isC = confirmed ? i === confirmedIdx : false;
        const sp = spread();
        let scale = s.scale, alpha = s.alpha * ok, solid = 0, x = s.x * sp * ok, z = s.z * ok, tilt = s.tilt;
        if (phase === 'solidify' || phase === 'rising' || phase === 'chat' || phase === 'sinking') {
          if (isC) {
            const g = ease(solidP);
            scale = s.scale + (1 - s.scale) * g; solid = g; x = s.x * sp * (1 - g); z = s.z * (1 - g); tilt = 0; alpha = ok;
            // once the real friend rises the card fades; Bati / groups stay as a solid figure until the chat is left
            if (e.kind === 'friend' && (phase === 'rising' || phase === 'chat' || phase === 'sinking')) alpha *= phase === 'rising' ? 1 - Math.min(1, riseP * 2.2) : 0;
            if (e.kind !== 'friend' && phase === 'sinking') alpha *= riseP;
          } else {
            const f = phase === 'solidify' ? ease(solidP) : 1;
            alpha *= 1 - f; x *= 1 - f * 0.9; z *= 1 - f * 0.9; scale *= 1 - 0.4 * f;
          }
        }
        const cell = cellOf(e);
        setHolo(j, x, z, o.figH * scale * (1 - sinkAt * 0.6), cell < 0 ? 0 : alpha, Math.max(0, cell), solid, tilt, (i * 0.137) % 1);
        aliveEntries.push(e);
        const sc = o.screen(PAD.x + x, top + 0.08, PAD.z + z), px = o.pxAt(PAD.x + x, top + 0.08, PAD.z + z);
        labels.push({ id: e.id, x: sc.x, y: sc.y, hpx: o.figH * scale * px, a: phase === 'open' ? Math.max(0, Math.min(1, alpha)) : 0, c: s.centre });
        j++;
      }
    }
    for (; j < HOLO_N; j++) setHolo(j, 0, 0, 0, 0, 0, 0, 0, 0);
    haA.needsUpdate = true; haB.needsUpdate = true;
    const aliveKey = aliveEntries.map((e) => e.id).join('|');
    if (aliveKey !== lastAlive) { lastAlive = aliveKey; emit({ type: 'alive', entries: aliveEntries.slice() }); }
    if (labels.length || aliveKey) emit({ type: 'labels', list: labels });
  }

  return {
    group, tick, open, close, confirm, leftChat, pointer, hit, setEntries, preload: () => preloadAll(entries),
    isOpen: () => phase !== 'closed', phase: () => phase,
    /** 0..1 while the picker is up: the camera comes in and looks at the pad */
    openAmount: () => ease(openK),
    /** the friend of a friend summon, for the world: its rise 0..1 (0 = under the pad .. 1 = standing) while the pad owns it */
    ride: (): { entry: SummonEntry; stage: 'solidify' | 'rising' | 'chat' | 'sinking'; k: number } | null => {
      if (!confirmed || confirmed.kind !== 'friend') return null;
      if (phase === 'solidify' || phase === 'rising' || phase === 'chat' || phase === 'sinking') return { entry: confirmed, stage: phase, k: phase === 'solidify' ? 0 : phase === 'chat' ? 1 : phase === 'rising' ? (times.rise ? Math.min(1, phaseT / times.rise) : 1) : 1 - (times.sink ? Math.min(1, phaseT / times.sink) : 1) };
      return null;
    },
    top, times,
    /** the instanced draws the pad adds: stone, vision, holograms */
    draws: 3,
    state: () => ({ phase, pos: car.pos, centre: entries[centreOf(car)]?.id ?? null, n: car.n, openK, sumK, alive: lastAlive, cells: cells.size, painted: painted.size, instances: N }),
    /** test hooks */
    debug: { setPos: (p: number) => { car = { ...car, pos: p, target: null }; }, setSum: (k: number) => { sumK = k; uni.uSum.value = k; }, setOpenK: (k: number) => { openK = k; } },
    dispose() {
      window.removeEventListener('keydown', onKey);
      group.removeFromParent();
      stoneGeo.dispose(); stoneMat.dispose(); stoneMap.dispose(); vg.dispose(); visMat.dispose(); hg.dispose(); holoMat.dispose(); atlas.dispose(); quad.dispose(); hq.dispose();
    },
  };
}
export type SummonPad = ReturnType<typeof createSummonPad>;
