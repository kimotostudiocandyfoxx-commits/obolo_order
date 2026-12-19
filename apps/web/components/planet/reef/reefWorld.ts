import { ensureWords, paintWord, wordFontSpec } from '@/components/frame/wordPaint';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from '@/components/meadow/look';
import { currentPlanet } from '@/lib/planet/current';
import { PLANETS } from '@/lib/planet/planets';
import { START, type TreeSpot } from '@/lib/meadow/world';

/**
 * Mercury's pastel reef (RULEBOOK R-PLANET-04; design/style-ac/planetmini rounds r71-r73): the Jupiter plaza with the same layout and
 * mechanics, dressed as a reef. My Island (the tall pink conch house, a Tripo GLB) stands where My Tree stands; the 8 oshi islands
 * stand on the ring: one shared islet GLB (instanced) + a small procedural shell landmark each (conch, scallop, cone, nautilus, turban,
 * coral cave, upright clam, sea-glass dome), every one with a round wooden door (all 8 are enterable) and a porthole, and one driftwood
 * mast with a canvas sail showing the oshi word (Jupiter's uchiwa). The ground is the sea: the meadow's ground mesh recoloured
 * (mint shallows) with the sea tile as colour-preserving paint detail (groundTexDir), the cliff lip as sand.
 *
 * Look (owner 12/19 second pass): sculpted parametric shells (whorls, ribs, flames, knobs) painted in pastel gouache vertex colour
 * with the meadow's brush tile as colour-preserving detail and a warm-brown painted rim ink; cloth sails with the uchiwa face.
 * Draws: the 8 islands 6 (see createReefIslands), My Island 2 (+ its ink). Triangles: see the screen check (scripts/screens, ?debug=1).
 * Jupiter never calls any of this (isReef() is false), so its meadow is unchanged.
 */
export const isReef = () => currentPlanet().world.style === 'reef';

/** the 8 placeholder oshi words (owner OK 12/19; R-BASE-06: names decided later) */
/** Mercury's 8 oshi words (the planet config's list: the sails, rooms and seat Showtime read the same one) */
export const REEF_WORDS: readonly string[] = PLANETS.mercury.oshiWords ?? [];
/** the word an oshi island shows on its sail (the ring order, as createReefIslands paints them): Showtime's seat word, the island's name */
export const reefWordOf = (trees: readonly TreeSpot[], uid: number): string | null => {
  const ring = trees.filter((t) => t.kind === 'ring');
  const i = ring.findIndex((t) => t.uid === uid);
  return i < 0 ? null : ring[i].word ?? REEF_WORDS[i % REEF_WORDS.length];
};
export type ShellKind = 'conch' | 'scallop' | 'cone' | 'nautilus' | 'turban' | 'cave' | 'clam' | 'glass';
export const REEF_SHELLS: ShellKind[] = ['conch', 'scallop', 'cone', 'nautilus', 'turban', 'cave', 'clam', 'glass'];

const ASSET = '/lab/planet/mercury/';
const CALM = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const Q = () => new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
const QN = (k: string, d: number) => { const v = Number(Q().get(k)); return Number.isFinite(v) && Q().has(k) ? v : d; };

// ---- ground and cliff recolour (vertex colours; the painted tiles add the strokes) ----------------------------------------------
const SEA = { mid: '#8fdcc8', light: '#b9ecd9', deep: '#5fc6c3' };
/** the meadow ground mesh as shallow sea: light mint in the middle, deeper turquoise toward the rim, soft large patches */
export function reefGround(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!col) return;
  const cM = new THREE.Color(SEA.mid), cL = new THREE.Color(SEA.light), cD = new THREE.Color(SEA.deep), c = new THREE.Color();
  let rMax = 1;
  for (let i = 0; i < pos.count; i++) rMax = Math.max(rMax, Math.hypot(pos.getX(i), pos.getZ(i)));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), f = Math.hypot(x, z) / rMax;
    c.copy(cL).lerp(cD, THREE.MathUtils.smoothstep(f, 0.3, 1.0));
    const n = Math.sin(x * 0.13 + 0.7) * Math.cos(z * 0.11 - 0.4) + 0.6 * Math.sin((x - z) * 0.06 + 1);
    c.lerp(cM, 0.2 + 0.15 * n);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}
/** the cliff: a pale sand lip, then peach / coral-pink rock bands (the island still floats in the cloud sea) */
export function reefCliff(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!col) return;
  const bands = [[-0.95, '#f3e2bd'], [-2.4, '#f2c9b2'], [-4.1, '#e9a99c'], [-6.0, '#d99a9c'], [-99, '#b98a9a']] as const;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    c.set(bands.find(([b]) => y >= b)?.[1] ?? '#b98a9a');
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

// ---- small geometry helpers --------------------------------------------------------------------------------------------------
type G = THREE.BufferGeometry;
type RGB = string | THREE.Color;
/** strip to position + normal + color, non-indexed (so every part merges), painted by fn(local x, y, z) */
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
const solid = (g: G, hex: string) => paint(g, () => hex);
const at = (g: G, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
  return g;
};
const C = (h: string) => new THREE.Color(h);
const mix = (a: RGB, b: RGB, t: number) => new THREE.Color(a as THREE.ColorRepresentation).lerp(new THREE.Color(b as THREE.ColorRepresentation), THREE.MathUtils.clamp(t, 0, 1));
/** a cheap deterministic hash noise in 0..1 (speckles, per-face jitter) */
const hash = (x: number, y: number, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

/**
 * a parametric surface (nu x nv quads) with smooth normals and per-vertex colour: pos(u, v) and col(u, v, p), u, v in 0..1.
 * `wrap` closes v (a lathe-like ring).
 */
/** the landmarks' surface detail (1 = near; the far LOD builds the same shells at a lower resolution) */
let SURF_K = 1;
function surf(nu0: number, nv0: number, pos: (u: number, v: number) => [number, number, number], col: (u: number, v: number, p: THREE.Vector3) => RGB, wrap = false): G {
  const nu = Math.max(3, Math.round(nu0 * SURF_K)), nv = Math.max(4, Math.round(nv0 * SURF_K));
  const P: number[] = [], K: number[] = [], I: number[] = [];
  const c = new THREE.Color(), v3 = new THREE.Vector3();
  const cols = wrap ? nv : nv + 1;
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j < cols; j++) {
      const u = i / nu, v = j / nv;
      const p = pos(u, v);
      P.push(...p);
      c.set(col(u, v, v3.set(...p)) as THREE.ColorRepresentation);
      K.push(c.r, c.g, c.b);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * cols + j, b = i * cols + ((j + 1) % cols), c2 = a + cols, d = b + cols;
      I.push(a, c2, b, b, c2, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  const ng = g.toNonIndexed();
  return ng;
}
/** flip a surface's winding (a back sheet) */
function flip(g: G): G {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
  for (let i = 0; i < p.count; i += 3)
    for (const at3 of [p, n, c]) {
      const t = [at3.getX(i + 1), at3.getY(i + 1), at3.getZ(i + 1)];
      at3.setXYZ(i + 1, at3.getX(i + 2), at3.getY(i + 2), at3.getZ(i + 2));
      at3.setXYZ(i + 2, t[0], t[1], t[2]);
    }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

/** the round-topped wooden door (planks, a hinge strap, a knob) with a stone step and, optionally, a porthole above; facing +z, bottom at y0, on z = zf */
function doorKit(zf: number, y0: number, w = 0.34, h = 0.5, port = true, py = 0.2): G[] {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, 0);
  sh.lineTo(w / 2, 0);
  sh.lineTo(w / 2, h - w / 2);
  sh.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  sh.lineTo(-w / 2, 0);
  const door = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false, curveSegments: 5 });
  const frame = new THREE.TorusGeometry(w / 2 + 0.03, 0.05, 5, 12, Math.PI);
  // R131 (owner: the doors look cheap): a dark ink arch behind the cream frame (the outline), a shadowed recess round the door (it is set INTO the shell) and two iron hinge straps
  const inkArch = new THREE.TorusGeometry(w / 2 + 0.035, 0.07, 4, 12, Math.PI);
  const rec = new THREE.Shape();
  const rw = w + 0.07, rh = h + 0.035;
  rec.moveTo(-rw / 2, 0);
  rec.lineTo(rw / 2, 0);
  rec.lineTo(rw / 2, rh - rw / 2);
  rec.absarc(0, rh - rw / 2, rw / 2, 0, Math.PI, false);
  rec.lineTo(-rw / 2, 0);
  const recess = new THREE.ShapeGeometry(rec, 8);
  const parts = [
    at(paint(door, (x, y) => {
      const plank = Math.abs(((x / w + 0.5) * 3) % 1 - 0.5) > 0.44;
      return plank ? '#7c4b2a' : Math.abs(y - h * 0.3) < 0.02 || Math.abs(y - h * 0.72) < 0.02 ? '#6d4a33' : mix('#b77744', '#a0633a', hash(x * 9, y * 3));
    }), 0, y0, zf - 0.01),
    at(solid(inkArch, '#5d3b26'), 0, y0 + h - w / 2, zf + 0.012),
    at(solid(recess, '#4b2f1e'), 0, y0 - 0.005, zf - 0.012),
    at(solid(new THREE.BoxGeometry(w * 0.4, 0.028, 0.02), '#4a3a34'), -w * 0.27, y0 + h * 0.3, zf + 0.065),
    at(solid(new THREE.BoxGeometry(w * 0.4, 0.028, 0.02), '#4a3a34'), -w * 0.27, y0 + h * 0.72, zf + 0.065),
    at(solid(frame, '#e9d6b8'), 0, y0 + h - w / 2, zf + 0.02),
    at(solid(new THREE.SphereGeometry(0.03, 5, 4), '#e8c070'), w * 0.28, y0 + h * 0.45, zf + 0.07),
    at(paint(new THREE.CylinderGeometry(w * 0.78, w * 0.85, 0.08, 7, 1, false, 0, Math.PI), (x, y, z) => mix('#efe2c6', '#d9c7a6', hash(x * 7, z * 7))), 0, y0 + 0.04, zf + 0.02, 0, -Math.PI / 2),
  ];
  if (port) {
    parts.push(at(paint(new THREE.TorusGeometry(0.11, 0.045, 5, 14), () => '#8a5a2c'), 0, y0 + h + py, zf + 0.01));
    parts.push(at(paint(new THREE.CircleGeometry(0.1, 10), (x, y) => (Math.abs(x) < 0.012 || Math.abs(y) < 0.012 ? '#c4893f' : y > 0.03 && x < -0.01 ? '#a7dfe0' : '#4f9aa6')), 0, y0 + h + py, zf + 0.005));
  }
  return parts;
}
/** a short rope lashing (two turns) round a pole at height y */
const lashing = (x: number, y: number, z: number, r: number) => [at(solid(new THREE.TorusGeometry(r + 0.012, 0.02, 3, 7), '#d8bf8c'), x, y, z, Math.PI / 2)];

/** the door spot of the last shell built (local: centre height, front z, width, height) */
let lastDoor = { y: 0.3, z: 0.5, w: 0.34, h: 0.5 };
/**
 * the door set flush into the shell's mouth: the front of the body (the parts built so far) is measured right where the door goes
 * (its width, from its sill to its top) and the door is set a little into that surface, so it sits in the shell, not in front of it
 */
function fitDoor(parts: G[], y0: number, w = 0.34, h = 0.5, port = true, py = 0.2) {
  let zf = 0.2;
  for (const g of parts) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      if (Math.abs(x) < w * 0.45 && y > y0 + h * 0.1 && y < y0 + h * 0.85) zf = Math.max(zf, p.getZ(i));
    }
  }
  zf -= 0.035;
  lastDoor = { y: y0 + h / 2, z: zf + 0.05, w, h };
  parts.push(...doorKit(zf, y0, w, h, port, py));
}

/** one shell landmark, about 1.5 tall, its base at y = 0, its door facing +z; each kind <= ~1,500 triangles with its door */
export function shellGeo(kind: ShellKind): G {
  const parts: G[] = [];
  const TAU = Math.PI * 2;
  switch (kind) {
    case 'conch': {
      // whorls winding up to a cream tip, a seam groove between them, knobs on the shoulders; a flared pearly lip round the door
      const T = 3.6;
      parts.push(surf(20, 26, (u, v) => {
        const w = (((v + u * T) % 1) + 1) % 1;
        const R = 0.74 * Math.pow(1 - u, 0.95) + 0.025;
        const bulge = 0.84 + 0.16 * Math.pow(Math.sin(Math.PI * w), 0.7) - 0.07 * Math.exp(-Math.pow(w * 10, 2)) - 0.07 * Math.exp(-Math.pow((1 - w) * 10, 2));
        const knob = 0.07 * Math.pow(Math.max(0, Math.cos(v * TAU * 8)), 3) * Math.exp(-Math.pow((w - 0.5) * 5, 2)) * (1 - u);
        const r = R * (bulge + knob);
        return [Math.cos(v * TAU) * r, u * 1.6, Math.sin(v * TAU) * r];
      }, (u, v) => {
        const w = (((v + u * T) % 1) + 1) % 1;
        const band = mix('#f7b9cc', '#fad3b6', 0.5 + 0.5 * Math.sin(TAU * (u * 2.2 + w * 0.6)));
        const c = mix(band, '#f8e7b0', smooth(0.62, 0.95, u));
        if (w < 0.08 || w > 0.95) c.lerp(C('#d98aa6'), 0.55);
        if (hash(Math.floor(v * 40), Math.floor(u * 30)) > 0.86) c.lerp(C('#e48aa0'), 0.5);
        return c;
      }, true));
      parts.push(at(paint(new THREE.TorusGeometry(0.34, 0.1, 5, 12, Math.PI * 1.05), (x, y) => mix('#fff1ec', '#f4b9c9', smooth(0.1, 0.34, y + 0.05))), 0, 0.02, 0.66, 0, 0, -0.025, [1, 1.35, 0.7]));
      fitDoor(parts, 0.04, 0.34, 0.5, true, 0.3);
      break;
    }
    case 'scallop': {
      // a fan of ribs (alternating peach / coral rays, lighter growth lines), a wavy rim, two hinge ears; a back sheet closes it
      const fan = (u: number, v: number, back: number): [number, number, number] => {
        const a = (u - 0.5) * 2.5, R = 0.82 * (1 + 0.035 * Math.cos(a * 18) * v);
        const rr = v * R;
        const rib = 0.05 * Math.pow(Math.abs(Math.cos(a * 9)), 0.6) * v;
        const z = back ? -(0.16 * Math.sin(Math.PI * v * 0.95) * Math.cos(a * 0.8)) : 0.3 * Math.sin(Math.PI * Math.min(1, v * 1.05) * 0.92) * Math.cos(a * 0.75) + rib;
        return [Math.sin(a) * rr * 1.05, 0.1 + Math.cos(a) * rr * 1.1, z];
      };
      const fcol = (u: number, v: number) => {
        const a = (u - 0.5) * 2.5;
        const ray = Math.cos(a * 9) > 0 ? '#f9c8a2' : '#f29c86';
        const c = mix('#fbeedd', ray, smooth(0.05, 0.6, v));
        if (Math.abs(((v * 7) % 1) - 0.5) < 0.05) c.lerp(C('#fff3e6'), 0.5);
        return c;
      };
      parts.push(surf(30, 12, (u, v) => fan(u, v, 0), fcol));
      parts.push(flip(surf(16, 6, (u, v) => fan(u, v, 1), () => '#f0b49b')));
      for (const s of [-1, 1]) parts.push(at(paint(new THREE.BoxGeometry(0.22, 0.16, 0.12), () => '#f4c3a3'), s * 0.16, 0.1, 0.02, 0, 0, s * 0.25));
      fitDoor(parts, 0.06, 0.3, 0.42, true, 0.17);
      break;
    }
    case 'cone': {
      // a tall cone shell: cream with a brown tent pattern, a spiral groove, a pale tip
      parts.push(surf(20, 24, (u, v) => {
        const R = 0.6 * Math.pow(1 - u, 1.15) * (u < 0.1 ? 0.92 + 0.8 * u : 1) + 0.02;
        const w = (((v + u * 4.5) % 1) + 1) % 1;
        const r = R * (1 - 0.04 * Math.exp(-Math.pow(w * 12, 2)));
        return [Math.cos(v * TAU) * r, u * 1.65, Math.sin(v * TAU) * r];
      }, (u, v) => {
        const w = (((v + u * 4.5) % 1) + 1) % 1;
        const tent = Math.sin(v * TAU * 9 + u * 30) * Math.sin(u * 46 + v * 6) > 0.35;
        const c = tent ? mix('#b9805a', '#9b6644', hash(Math.floor(v * 30), Math.floor(u * 20))) : mix('#f8edd6', '#f0dcb8', u);
        if (w < 0.06) c.lerp(C('#c9a07a'), 0.6);
        return c.lerp(C('#fff6e8'), smooth(0.8, 1, u));
      }, true));
      fitDoor(parts, 0.04, 0.3, 0.44, false);
      parts.push(at(solid(new THREE.TorusGeometry(0.085, 0.028, 4, 10), '#c4893f'), 0, 0.82, 0.3), at(solid(new THREE.CircleGeometry(0.075, 8), '#4f9aa6'), 0, 0.82, 0.295));
      break;
    }
    case 'nautilus': {
      // a logarithmic coil swept in the upright plane (chambers growing to the mouth), cream with brown flame stripes; the mouth pearly
      const th0 = 0.6, th1 = TAU * 1.55, a = 0.075, b = 0.21;
      const cen = (t: number) => { const r = a * Math.exp(b * t); return [Math.cos(t) * r, Math.sin(t) * r, r] as const; };
      parts.push(surf(44, 12, (u, v) => {
        const t = th0 + u * (th1 - th0);
        const [cx, cy, r] = cen(t);
        const rho = 0.5 * r;
        const nx = Math.cos(t), ny = Math.sin(t), ph = v * TAU;
        return [cx + nx * Math.cos(ph) * rho, cy + ny * Math.cos(ph) * rho, Math.sin(ph) * rho * 1.15];
      }, (u, v) => {
        const t = th0 + u * (th1 - th0);
        const flame = Math.sin(t * 7 + Math.cos(v * TAU) * 1.3) > 0.25 && u < 0.85 && Math.cos(v * TAU) > -0.2;
        const c = flame ? mix('#c98a5c', '#b26f45', hash(Math.floor(t * 7), 1)) : mix('#f7ecdf', '#efdcc6', v);
        return u > 0.97 ? C('#fbe6ee') : c;
      }, true));
      const g0 = mergeGeometries(parts.splice(0))!;
      g0.computeBoundingBox();
      const bb = g0.boundingBox!;
      g0.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, 0);
      g0.scale(1.45 / (bb.max.y - bb.min.y), 1.45 / (bb.max.y - bb.min.y), 1.45 / (bb.max.y - bb.min.y));
      parts.push(g0);
      fitDoor(parts, 0.04, 0.28, 0.38, false);
      break;
    }
    case 'turban': {
      // a round turban: rows of knobs winding up, sea green with a cream spiral band and a mother-of-pearl cap
      parts.push(surf(16, 28, (u, v) => {
        const R = 0.78 * Math.sqrt(Math.max(0, 1 - Math.pow(u * 0.98, 2.2))) * (u < 0.08 ? 0.9 + u : 1) + 0.02;
        const w = (((v + u * 3) % 1) + 1) % 1;
        const knob = 0.09 * Math.pow(Math.max(0, Math.cos(v * TAU * 10)), 4) * Math.pow(Math.max(0, Math.sin(w * TAU)), 2);
        const r = R * (1 + knob);
        return [Math.cos(v * TAU) * r, u * 1.2, Math.sin(v * TAU) * r];
      }, (u, v) => {
        const w = (((v + u * 3) % 1) + 1) % 1;
        const c = mix('#a8d2ae', '#6aa58e', smooth(0, 1, Math.sin(w * Math.PI)));
        if (w > 0.8 && w < 0.92) c.lerp(C('#f5ecd4'), 0.8);
        if (Math.pow(Math.max(0, Math.cos(v * TAU * 10)), 4) * Math.sin(w * TAU) > 0.6) c.lerp(C('#e8f2d8'), 0.5);
        return c.lerp(C('#f2e6f4'), smooth(0.9, 1, u));
      }, true));
      fitDoor(parts, 0.05, 0.34, 0.48, true, 0.16);
      break;
    }
    case 'cave': {
      // K-POP (r73 6a): a low lumpy coral cave with polyp dots, branching coral on top, a rim round the door, a porthole above
      parts.push(surf(10, 22, (u, v) => {
        const ph = u * Math.PI / 2, th = v * TAU;
        const lump = 1 + 0.09 * Math.sin(th * 5 + u * 7) * Math.sin(u * 9 + 1) + 0.05 * Math.sin(th * 11 - u * 13);
        const r = 0.86 * Math.cos(ph) * lump;
        return [Math.cos(th) * r * 1.1, Math.sin(ph) * 0.95 * lump, Math.sin(th) * r * 0.92];
      }, (u, v, p) => {
        const c = mix('#f7b39f', '#ee8ea6', u + 0.15 * Math.sin(v * 30));
        if (hash(Math.floor(p.x * 18), Math.floor(p.y * 18), Math.floor(p.z * 18)) > 0.8) c.lerp(C('#ffe2d6'), 0.7);
        return c;
      }, true));
      const branch = (x: number, y: number, z: number, h: number, lean: number, col: string, depth: number) => {
        parts.push(at(solid(new THREE.CylinderGeometry(0.035 * h, 0.06 * h, h * 0.5, 5, 1, true), col), x + Math.sin(lean) * h * 0.25, y + h * 0.24, z, 0, 0, -lean));
        parts.push(at(solid(new THREE.SphereGeometry(0.045 * h, 5, 3), col), x + Math.sin(lean) * h * 0.5, y + h * 0.48, z));
        if (depth > 0)
          for (const s of [-1, 1]) branch(x + Math.sin(lean) * h * 0.35, y + h * 0.33, z + s * 0.03, h * 0.6, lean + s * 0.7, col, depth - 1);
      };
      branch(-0.4, 0.62, -0.05, 0.7, -0.2, '#f6a089', 1);
      branch(0.32, 0.7, -0.2, 0.8, 0.25, '#ef87b2', 1);
      branch(0.02, 0.85, -0.32, 0.6, 0.05, '#f9c08a', 1);
      parts.push(at(paint(new THREE.TorusGeometry(0.24, 0.07, 4, 10, Math.PI), () => '#f9cdb8'), 0, 0.27, 0.74, 0, 0, 0, [1, 1.25, 0.8]));
      fitDoor(parts, 0.03, 0.32, 0.42, true, 0.14);
      break;
    }
    case 'clam': {
      // 歌い手 (r73 7b): an upright pearl clam cottage: a ribbed back valve with a wavy rim (lavender outside, nacre bands inside), a
      // small front valve as the porch, the door at its base, a porthole, a pearl beside
      const valve = (u: number, v: number, back: number): [number, number, number] => {
        const a = (u - 0.5) * 2.7, R = 0.84 * (1 + 0.05 * Math.cos(a * 12) * v);
        const rr = v * R;
        return [Math.sin(a) * rr * 1.08, 0.06 + Math.cos(a) * rr * 1.18, back ? -0.18 * Math.sin(Math.PI * v) * Math.cos(a * 0.7) : 0.26 * Math.sin(Math.PI * Math.min(1, v * 1.06) * 0.9) * Math.cos(a * 0.7) + 0.035 * Math.abs(Math.cos(a * 8)) * v];
      };
      parts.push(surf(26, 11, (u, v) => valve(u, v, 0), (u, v) => {
        const a = (u - 0.5) * 2.7;
        const c = mix('#fbf3f1', '#e7d6f2', 0.5 + 0.5 * Math.cos(a * 4 + v * 3));
        if (Math.abs(((v * 5 + 0.3 * Math.sin(a * 3)) % 1) - 0.5) < 0.07) c.lerp(C('#f9dbe6'), 0.7);
        return c.lerp(C('#d9c2ef'), smooth(0.85, 1, v) * 0.6);
      }));
      parts.push(flip(surf(16, 6, (u, v) => valve(u, v, 1), (u, v) => mix('#cdb6e6', '#b79fd8', v))));
      parts.push(at(paint(new THREE.SphereGeometry(0.42, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), (x, y, z) => mix('#f3e3f5', '#d8c3ec', Math.abs(Math.cos(Math.atan2(x, z) * 6)))), 0, 0, 0.32, 0, 0, 0, [1.25, 0.35, 0.8]));
      parts.push(at(paint(new THREE.SphereGeometry(0.2, 10, 7), (x, y) => (y > 0.08 && x < 0 ? '#ffffff' : mix('#f7f1ee', '#e2d6dc', 0.5 - y * 2))), 0.68, 0.22, 0.32));
      fitDoor(parts, 0.13, 0.3, 0.44, true, 0.15);
      break;
    }
    case 'glass': {
      // a dome of frosted sea-glass pieces (each face its own pastel, a few paler glints painted as flat shapes), cream grout, a pearl finial
      const g = new THREE.IcosahedronGeometry(0.8, 2).toNonIndexed();
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0);
      g.scale(1, 0.92, 1);
      g.computeVertexNormals();
      const glass = ['#bfe9dc', '#cde3f6', '#e6d6f3', '#c9f0e6', '#f3e0ea', '#d8f2d0', '#b8e0ea'];
      const cols: string[] = [];
      for (let f = 0; f < p.count / 3; f++) cols.push(hash(f, 3) > 0.88 ? '#f6fbfb' : glass[Math.floor(hash(f, 7) * glass.length)]);
      let k = 0;
      parts.push(paint(g, () => cols[Math.floor(k++ / 3)]));
      parts.push(at(solid(new THREE.TorusGeometry(0.8, 0.035, 3, 24), '#f2e8d2'), 0, 0.02, 0, Math.PI / 2));
      parts.push(at(paint(new THREE.SphereGeometry(0.09, 8, 6), (x, y) => (y > 0.03 ? '#ffffff' : '#efe6ea')), 0, 0.78, 0));
      fitDoor(parts, 0.03, 0.3, 0.42, true, 0.1);
      break;
    }
  }
  return mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)))!;
}

/** a driftwood mast (base at y = 0) with its yard and rope lashings */
export const MAST_H = 2.3, YARD_W = 1.6;
export const mastGeo = () => {
  const wood = (x: number, y: number) => mix('#a3714a', '#8a5c3b', hash(Math.floor(y * 9), Math.floor(x * 9)));
  const parts = [
    at(paint(new THREE.CylinderGeometry(0.055, 0.08, MAST_H, 6, 2, true), wood), 0, MAST_H / 2, 0),
    at(paint(new THREE.CylinderGeometry(0.04, 0.045, YARD_W, 5, 1, true), wood), YARD_W / 2 - 0.05, MAST_H - 0.12, 0, 0, 0, Math.PI / 2),
    at(paint(new THREE.SphereGeometry(0.07, 5, 4), () => '#9b6a3e'), 0, MAST_H + 0.02, 0),
    ...lashing(0, MAST_H - 0.2, 0, 0.05),
    ...lashing(0, 0.5, 0, 0.07),
  ];
  return mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)))!;
};
/** triangles of one landmark (+ its mast), for the perf check */
export const shellTris = (k: ShellKind) => (shellGeo(k).attributes.position.count + mastGeo().attributes.position.count) / 3;

/** the canvas sail atlas: one cloth sail per word (4 x 2 cells): weave, soft vertical folds, a hem, rope ties at the top corners */
export const SAIL_W = 512, SAIL_H = 320;
export function drawSails(g: CanvasRenderingContext2D, words: string[], family: string) {
  const W = SAIL_W, H = SAIL_H;
  g.clearRect(0, 0, W * 4, H * 2);
  words.forEach((w, i) => {
    const x0 = (i % 4) * W, y0 = Math.floor(i / 4) * H;
    g.save();
    g.translate(x0, y0);
    const cloth = new Path2D();
    cloth.moveTo(18, 22);
    cloth.quadraticCurveTo(W / 2, 40, W - 18, 22);
    cloth.quadraticCurveTo(W - 6, H / 2, W - 30, H - 30);
    cloth.quadraticCurveTo(W / 2, H - 4, 26, H - 26);
    cloth.quadraticCurveTo(8, H / 2, 18, 22);
    g.save();
    g.clip(cloth);
    // canvas base: warm cream with soft vertical folds (light / shade bands) and a fine weave
    const grd = g.createLinearGradient(0, 0, W, 0);
    for (let k = 0; k <= 6; k++) grd.addColorStop(k / 6, k % 2 ? '#f3e3c2' : '#fdf4df');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.09;
    g.fillStyle = '#8a6a44';
    for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    for (let x = 0; x < W; x += 5) g.fillRect(x, 0, 1, H);
    // soft folds hanging from the yard: long tapered shade / light strokes, wider toward the free bottom edge
    const r = (n: number) => { const s = Math.sin((i * 31 + n) * 12.9898) * 43758.5; return s - Math.floor(s); };
    for (let k = 0; k < 9; k++) {
      const x = 30 + ((k + 0.5) / 9) * (W - 60) + (r(k) - 0.5) * 20, wd = 8 + r(k + 9) * 16;
      g.globalAlpha = k % 2 ? 0.22 : 0.3;
      g.fillStyle = k % 2 ? '#b8956a' : '#fffaf0';
      g.beginPath();
      g.moveTo(x - 2, 20);
      g.quadraticCurveTo(x - wd, H * 0.6, x - wd * 1.4, H);
      g.lineTo(x + wd * 1.4, H);
      g.quadraticCurveTo(x + wd, H * 0.6, x + 2, 20);
      g.fill();
    }
    // shade under the yard and along the bottom (the cloth curls)
    const sh = g.createLinearGradient(0, 0, 0, H);
    sh.addColorStop(0, 'rgba(150,110,70,0.28)');
    sh.addColorStop(0.16, 'rgba(150,110,70,0)');
    sh.addColorStop(0.85, 'rgba(150,110,70,0)');
    sh.addColorStop(1, 'rgba(150,110,70,0.3)');
    g.globalAlpha = 1;
    g.fillStyle = sh;
    g.fillRect(0, 0, W, H);
    // hem
    g.strokeStyle = 'rgba(160,120,80,0.55)';
    g.lineWidth = 6;
    g.setLineDash([10, 7]);
    g.stroke(cloth);
    g.setLineDash([]);
    g.restore();
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(122,82,52,0.7)';
    g.stroke(cloth);
    // rope ties at the two top corners
    for (const tx of [26, W - 26]) {
      g.strokeStyle = '#c8a46a';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(tx, 6);
      g.lineTo(tx, 34);
      g.stroke();
      g.fillStyle = '#b08a52';
      g.beginPath();
      g.arc(tx, 30, 8, 0, Math.PI * 2);
      g.fill();
    }
    // the word: the shared painter and face of the uchiwa words (components/frame/wordPaint.ts: ?textfx= ?textfont=; default Kaisei Decol Bold, owner 12/19), fitted to the cloth
    let fs = Math.min(150, Math.floor((W - 90) / Math.max(2.2, w.length * 0.95)));
    g.font = wordFontSpec(fs);
    while (g.measureText(w).width > W - 80 && fs > 40) g.font = wordFontSpec((fs -= 4));
    g.save();
    // a little inward from the mast side (the cloth's left edge hangs on the mast: at a side angle the pole hid the first letter)
    g.translate(W / 2 + 22, H / 2);
    paintWord(g, [w], fs, () => 8, { ink: '#5b3a22', seed: w.length * 11 + fs });
    g.restore();
    g.restore();
  });
}

/**
 * the ink as a painted rim instead of a hull (zero extra triangles, no extra draw): where the surface turns away from the eye the
 * colour goes to the meadow ink's warm brown, a soft-edged band like a brush line. Used on the landmarks, the islets and My Island
 * gets the same (its hull cost 7k triangles, over the plaza budget next to it).
 */
function rimInk(m: THREE.Material, key: string, width = 0.3) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, rr) => {
    prev?.call(m, sh, rr);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
  { float rim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.20, 0.13), smoothstep(${(1 - width).toFixed(3)}, ${(1 - width * 0.45).toFixed(3)}, rim) * 0.9); }`,
    );
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'rimink' + key;
  m.needsUpdate = true;
}

/**
 * the wet band: just above the waterline the sand and rock are darker and a little cooler, as wet sand (world height, so it follows the
 * sink and the bob); paired with the foam ring on the water, the islands read as standing IN the sea
 */
function wetBand(m: THREE.Material, key: string) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, rr) => {
    prev?.call(m, sh, rr);
    sh.vertexShader = 'varying float vWY;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  { vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
    vWY = (modelMatrix * wp).y; }`,
    );
    sh.fragmentShader = 'varying float vWY;\n' + sh.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n  diffuseColor.rgb *= mix(vec3(0.78, 0.84, 0.86), vec3(1.0), smoothstep(0.05, 0.42, vWY));',
    );
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'wet' + key;
  m.needsUpdate = true;
}

/** the waterline foam: a painted ring of broken cream / mint strokes (one canvas, drawn once) */
function foamTex(): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const m = S / 2;
  for (let pass = 0; pass < 3; pass++)
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2 + pass * 0.03, r = S * (0.36 + pass * 0.045) + Math.sin(a * 7 + pass) * 6;
      g.save();
      g.translate(m + Math.cos(a) * r, m + Math.sin(a) * r);
      g.rotate(a + Math.PI / 2);
      g.globalAlpha = pass === 0 ? 0.9 : pass === 1 ? 0.55 : 0.3;
      g.fillStyle = pass === 1 ? '#d2f4e8' : '#fffaf0';
      g.beginPath();
      g.ellipse(0, 0, 14 - pass * 3, 5 - pass, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- My Island's growth (owner 12/19: r77 concept): the conch house grows by ADDING parts, scaled only a little --------------------
/** My Island's scale per stage 1..8 (stage 0 is the sprout: the house is not shown) */
export const REEF_STAGE_SCALE = [0, 0.55, 0.6, 0.66, 0.72, 0.8, 0.87, 0.94, 1];
/** the sprout (stage 0): a little pink shell peeking out of a sand mound, a starfish; local units (My Island's centre at 0) */
function sproutGeo(): G {
  const mound = new THREE.SphereGeometry(2.2, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  mound.scale(1, 0.32, 1);
  const parts: G[] = [paint(mound, (x, y, z) => mix('#f3e2bd', '#e6c995', 0.5 + 0.5 * Math.sin(x * 3) * Math.cos(z * 2.4) - y * 0.6))];
  parts.push(shellGeo('conch').applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, 0.25, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0.4, 0.15)), new THREE.Vector3(0.9, 0.9, 0.9))));
  parts.push(at(solid(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 5), '#f2a066'), 1.2, 0.55, 1.1, 0.2, 0.3));
  return mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)))!;
}
/**
 * the added parts at stage-8 size (local: My Island's centre at 0, its door toward +z, the GLB 11 tall): each part has the stage it
 * arrives at. One merged vertex-coloured mesh per stage (one draw), rebuilt only when the stage changes.
 */
function growthParts(): { stage: number; g: G }[] {
  const out: { stage: number; g: G }[] = [];
  const wood = (x: number, y: number) => mix('#a3714a', '#8a5c3b', hash(Math.floor(y * 5), Math.floor(x * 5)));
  // 2: a short wooden pier out of the front-right into the water
  {
    // (out to the right, along the shore: seen end-on from the plaza a pier toward the camera read as a standing board)
    const ps: G[] = [at(paint(new THREE.BoxGeometry(4.6, 0.16, 1.5), (x, y, z) => (Math.abs(((x + 2.3) * 2.2) % 1 - 0.5) > 0.44 ? '#7c4b2a' : wood(x, z))), 5.6, 0.55, 4.6)];
    for (const [x, z] of [[3.6, 3.95], [3.6, 5.25], [7.6, 3.95], [7.6, 5.25]]) ps.push(at(paint(new THREE.CylinderGeometry(0.11, 0.13, 1.4, 5, 1, true), wood), x, 0.0, z));
    out.push({ stage: 2, g: mergeGeometries(ps.map((x) => x.toNonIndexed()))! });
  }
  // 3: a lantern post at the pier's end, a coral garden by the door
  {
    const ps: G[] = [at(paint(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 5, 1, true), wood), 7.6, 1.7, 5.2)];
    ps.push(at(solid(new THREE.BoxGeometry(0.38, 0.42, 0.38), '#5d5260'), 7.6, 2.95, 5.2), at(solid(new THREE.BoxGeometry(0.28, 0.3, 0.28), '#f7e3a4'), 7.6, 2.95, 5.2), at(solid(new THREE.ConeGeometry(0.3, 0.25, 4), '#4c4250'), 7.6, 3.28, 5.2, 0, Math.PI / 4));
    const coral = (x: number, z: number, h: number, col: string, lean: number) => {
      ps.push(at(solid(new THREE.CylinderGeometry(0.06 * h, 0.1 * h, h * 0.6, 5, 1, true), col), x + Math.sin(lean) * h * 0.3, 0.3 + h * 0.3, z, 0, 0, -lean));
      for (const sg of [-1, 1]) ps.push(at(solid(new THREE.CylinderGeometry(0.04 * h, 0.07 * h, h * 0.4, 5, 1, true), col), x + Math.sin(lean) * h * 0.45 + sg * 0.12 * h, 0.3 + h * 0.62, z, 0, 0, -lean - sg * 0.7));
    };
    coral(-3.2, 4.2, 1.3, '#f39a86', -0.2); coral(-2.4, 4.8, 1.0, '#ef88a8', 0.25); coral(-3.9, 3.4, 0.9, '#f7b08f', 0.1); coral(-1.7, 5.3, 0.7, '#f39a86', -0.3);
    out.push({ stage: 3, g: mergeGeometries(ps.map((x) => (x.index ? x.toNonIndexed() : x)))! });
  }
  // 4: strands of pearls draped across the front of the shell (two sagging arcs)
  {
    const ps: G[] = [];
    for (const [y, r, n] of [[5.2, 3.2, 15], [6.9, 2.4, 11]] as const)
      for (let i = 0; i <= n; i++) {
        const t = i / n, a = -1.2 + t * 2.4;
        ps.push(at(paint(new THREE.SphereGeometry(0.15, 5, 3), (x2, y2) => (y2 > 0.05 ? '#ffffff' : '#efe6ea')), Math.sin(a) * r, y - 0.5 * Math.sin(Math.PI * t), Math.cos(a) * r + 0.2));
      }
    out.push({ stage: 4, g: mergeGeometries(ps.map((x) => x.toNonIndexed()))! });
  }
  // 5: pennant bunting from the spire to a pole by the pier
  {
    const ps: G[] = [at(paint(new THREE.CylinderGeometry(0.07, 0.09, 5.4, 5, 1, true), wood), 5.0, 2.7, 1.6)];
    const A = new THREE.Vector3(0.2, 9.4, 0.4), B = new THREE.Vector3(5.0, 5.3, 1.6), cols = ['#f6b9c8', '#f7d36a', '#8fdcc8', '#b9a4f4', '#f39a86', '#bfe6f7'];
    for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 12, p = A.clone().lerp(B, t);
      p.y -= 0.9 * Math.sin(Math.PI * t);
      const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.22, 0, 0), new THREE.Vector3(0.22, 0, 0), new THREE.Vector3(0, -0.5, 0)]);
      tri.computeVertexNormals();
      const yaw = Math.atan2(B.x - A.x, B.z - A.z) + Math.PI / 2;
      ps.push(at(solid(tri.clone(), cols[i % cols.length]), p.x, p.y, p.z, 0, yaw), flip(at(solid(tri, cols[i % cols.length]), p.x, p.y, p.z, 0, yaw)));
    }
    out.push({ stage: 5, g: mergeGeometries(ps.map((x) => (x.index ? x.toNonIndexed() : x)))! });
  }
  // 6: a second small conch annex on the left, its own door and porthole
  out.push({ stage: 6, g: shellGeo('conch').applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(-5.0, 0.2, 0.6), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.35, 0)), new THREE.Vector3(2.3, 2.3, 2.3))) });
  // 7: a little balcony round the front of the shell (a rail on posts), a rowboat at the pier
  {
    // a light rail on thin posts hugging the shell (a solid floor ring read as a heavy hat brim)
    const ps: G[] = [at(paint(new THREE.TorusGeometry(4.0, 0.08, 4, 24, Math.PI * 1.1), wood), 0, 4.55, 0.3, Math.PI / 2, 0, Math.PI * 0.95)];
    ps.push(at(paint(new THREE.TorusGeometry(4.0, 0.06, 3, 24, Math.PI * 1.1), wood), 0, 4.0, 0.3, Math.PI / 2, 0, Math.PI * 0.95));
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI * 0.55 + (i / 8) * Math.PI * 1.1;
      ps.push(at(paint(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 4, 1, true), wood), Math.sin(a) * 4.0, 4.2, 0.3 + Math.cos(a) * 4.0));
    }
    const hull = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    hull.scale(0.8, 0.45, 1.8);
    ps.push(at(paint(hull, (x, y) => (y > -0.12 ? '#f7e3c2' : '#e88f8f')), 6.2, 0.32, 6.9, 0, 1.4));
    out.push({ stage: 7, g: mergeGeometries(ps.map((x) => (x.index ? x.toNonIndexed() : x)))! });
  }
  // 8: a small lighthouse lamp on the spire (painted glass, no glow), more shells round the islet
  {
    const ps: G[] = [at(paint(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 10), (x, y) => (Math.floor((y + 0.45) * 4) % 2 ? '#fff1e6' : '#ef8f9f')), 0.15, 9.6, 0.25)];
    ps.push(at(solid(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 10), '#f9eebc'), 0.15, 10.3, 0.25), at(solid(new THREE.ConeGeometry(0.5, 0.45, 10), '#c96f82'), 0.15, 10.78, 0.25));
    for (let i = 0; i < 7; i++) {
      const a = -1.6 + i * 0.5;
      ps.push(at(paint(new THREE.SphereGeometry(0.35, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), (x) => mix('#fbe3d6', '#f6c6d2', 0.5 + x)), Math.sin(a) * 5.4, 0.25, Math.cos(a) * 5.4, 0, a, 0, [1, 0.5, 1.2]));
    }
    out.push({ stage: 8, g: mergeGeometries(ps.map((x) => (x.index ? x.toNonIndexed() : x)))! });
  }
  return out;
}

export type ReefIslands = {
  group: THREE.Group;
  /** the player's spot: near islands get the GLB islet, far ones the mound */
  update(fx: number, fz: number): void;
  /** every frame: the sails' flutter, the islands' gentle bob, the waterline foam */
  tick(dt: number): void;
  /** the oshi islands' doors in world space (the tap targets: only a door enters, as the oshi trees' doors) */
  doors: { uid: number; x: number; y: number; z: number; w: number; h: number }[];
  /** the foam rings at the waterline (outside the bobbing group: the water does not bob) */
  foam: THREE.Mesh | null;
  /** My Island's growth stage 0..8 (0 = the sprout); returns its height now (for the stage-up puff) */
  setHomeStage(s: number): number;
  homeStage(): number;
  /** the growth parts' triangles now (the perf check) */
  homeGrowthTris(): number;
  /** the host's member colour on My Island's conch (null = as painted pink) */
  setHomeTint(hex: string | null): void;
  dispose(): void;
};
type Keep = <T extends { dispose(): void }>(x: T) => T;
type LoadGlb = (url: string) => Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null>;
export type ReefLook = {
  /** the meadow's ink: inverted hulls (extras.hullMaterial / hullOf) */
  hull?: { material(width: number, key: string): THREE.Material; of(im: THREE.InstancedMesh, width: number, key: string): THREE.InstancedMesh };
  /** colour-preserving brush detail (extras.loadPaintTex + paintDetail) */
  paint?: (m: THREE.Material, scale: number, key: string, strength: number) => void;
  /** the word face family stack (frame/fonts loadWordFont('mercury')) */
  wordFont?: Promise<string>;
  /** the meadow's globe bend for flat world-space overlays (look.bend) */
  bend?: <M extends THREE.Material>(m: M, key?: string) => M;
  /** the host's member colour (lib/planet/memberColor.ts): My Island's pink conch is drawn toward it (null = as painted) */
  homeTint?: string | null;
};

/**
 * Builds My Island + the 8 oshi islands on the meadow's tree spots (home + ring). The GLBs load async (the procedural landmarks and
 * sails show at once); until the islet GLB is in, every island uses the sand mound.
 * Draws for the 8 islands: near islets 1, far mounds 1, landmarks + masts 1, sails 1 = 4 (their ink is the painted rim). My Island: 1.
 */
/**
 * the member colour on the conch (owner 12/19): only its pink paint (red clearly above green, blue not below green: never the brown
 * wood) is drawn toward the colour at the texel's
 * own brightness, so the shading and the brush paint stay; cream, white, wood and the door keep their colours. One uniform, no draw.
 */
function memberTint(m: THREE.Material, u: { value: THREE.Vector4 }) {
  const prev = m.onBeforeCompile;
  const recolor = `
  { float pink = smoothstep(0.04, 0.14, C.r - C.g) * smoothstep(-0.05, 0.02, C.b - C.g);
    vec3 t = uMemberTint.rgb * (dot(C.rgb, vec3(0.3, 0.55, 0.15)) / max(0.05, dot(uMemberTint.rgb, vec3(0.3, 0.55, 0.15))));
    C.rgb = mix(C.rgb, min(t, vec3(1.0)), pink * uMemberTint.a); }`;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uMemberTint = u;
    sh.fragmentShader = 'uniform vec4 uMemberTint;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>\n#ifdef USE_MAP\n#define C diffuseColor\n${recolor}\n#undef C\n#endif`)
      .replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP\n  vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );\n#define C emissiveColor\n${recolor}\n#undef C\n  totalEmissiveRadiance *= emissiveColor.rgb;\n#endif`);
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'mtint';
}

export function createReefIslands(keep: Keep, trees: TreeSpot[], loadGlb: LoadGlb, look: ReefLook = {}): ReefIslands {
  const group = new THREE.Group();
  // the host's member colour on the conch (rgb + strength; strength 0 = as painted)
  const homeTint = { value: new THREE.Vector4(1, 1, 1, 0) };
  const setHomeTint = (hex: string | null) => {
    if (!hex) return void homeTint.value.setW(0);
    const c = new THREE.Color(hex);
    homeTint.value.set(c.r, c.g, c.b, 0.85);
  };
  setHomeTint(look.homeTint ?? null);
  group.name = 'reef';
  const home = trees.find((t) => t.kind === 'home');
  const ring = trees.filter((t) => t.kind === 'ring');
  const ISLET = QN('isletscale', 2.6), TOP = QN('islettop', 0.37), SHELL = QN('shellscale', 2.5), HOME_H = QN('homeh', 11);
  // My Island faces the player (its door toward the plaza's start, owner 12/19); ?reefyaw=0 = the old sideways turn. A little fuller
  // round the spire (it read flat from the side): ?homefat=1 = the model's own proportions
  const HOME_YAW = QN('reefyaw', -Math.PI / 2), HOME_FAT = QN('homefat', 1.22);
  // every island sits IN the water (owner 12/19: they looked afloat): the islet sunk by SINK (its sandy foot under the waterline)
  const SINK = QN('reefsink', 0.75), ISLET_Y = -0.25 - SINK, LAND_Y = ISLET * TOP - SINK;
  const INK = look.hull && Q().get('reefink') !== '0';
  const vc = keep(toon({ vertexColors: true }, 'reefvc'));
  look.paint?.(vc, 2.2, 'reefvc', 0.28);
  if (INK) rimInk(vc, 'vc', 0.26);
  // the landmarks + masts, one merged draw; each door faces the plaza's start (where the player comes from)
  const yawOf = (t: TreeSpot) => Math.atan2(START.x - t.x, START.z - t.z);
  const place = (t: TreeSpot) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, LAND_Y, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawOf(t), 0)), new THREE.Vector3(SHELL, SHELL, SHELL));
  const doors: ReefIslands['doors'] = [];
  const MAST_X = -1.0, MAST_Z = -0.15;
  // each island's landmark twice: near (full) and far (the same shell at ~40 % of the surface resolution, from the plaza's far side its
  // shape reads the same); the near / far merge is rebuilt only when an island crosses LM_FAR (a few times a minute while moving)
  const nearParts: G[] = [], farParts: G[] = [];
  const parts = nearParts;
  ring.forEach((t, i) => {
    SURF_K = 0.4;
    farParts.push(shellGeo(REEF_SHELLS[i % REEF_SHELLS.length]).applyMatrix4(place(t)));
    SURF_K = 1;
    parts.push(shellGeo(REEF_SHELLS[i % REEF_SHELLS.length]).applyMatrix4(place(t)));
    // the shell sits IN the sand (owner 12/19: some looked afloat): set a little lower, and a low mound of sand heaped round its foot
    // (set back from the door so the step stays clear), darker wet grains at its edge
    {
      const mound = new THREE.SphereGeometry(1, 14, 3, 0, Math.PI * 2, 0, Math.PI / 2);
      mound.scale(0.95, 0.13, 0.85);
      parts.push(paint(mound, (x, y, z) => mix('#f1dcb0', '#d9bd8c', Math.max(0, Math.hypot(x / 0.95, z / 0.85) - 0.6) * 2.2 + 0.25 * hash(Math.floor(x * 9), Math.floor(z * 9)) - y * 2)).applyMatrix4(place(t).multiply(new THREE.Matrix4().makeTranslation(0, -0.02, -0.22))));
    }
    const dp = new THREE.Vector3(0, lastDoor.y, lastDoor.z).applyMatrix4(place(t));
    doors.push({ uid: t.uid, x: dp.x, y: dp.y, z: dp.z, w: lastDoor.w * SHELL, h: lastDoor.h * SHELL });
    parts.push(mastGeo().applyMatrix4(place(t).multiply(new THREE.Matrix4().makeTranslation(MAST_X, 0, MAST_Z))));
  });
  // per island: [near shell, mound, mast] in nearParts (3 each); the far shell in farParts
  const LM_FAR = QN('reeflmlod', 20);
  const lm = new THREE.Mesh(new THREE.BufferGeometry(), vc);
  lm.frustumCulled = false;
  if (ring.length) group.add(lm);
  let lmKey = '';
  const setLandmarkLod = (fx: number, fz: number) => {
    const far = ring.map((t) => Math.hypot(t.x - fx, t.z - fz) > LM_FAR);
    const key = far.map((f) => (f ? 1 : 0)).join('');
    if (key === lmKey || !ring.length) return;
    lmKey = key;
    const use: G[] = [];
    ring.forEach((_, i) => use.push(far[i] ? farParts[i] : nearParts[i * 3], nearParts[i * 3 + 1], nearParts[i * 3 + 2]));
    const old = lm.geometry;
    lm.geometry = mergeGeometries(use)!;
    old.dispose();
  };
  setLandmarkLod(0, 1e9);
  // the sails: one atlas, one draw; cloth (billow, sag, folds in the paint) and a gentle flutter in the vertex shader
  const words = ring.map((t, i) => t.word ?? REEF_WORDS[i % REEF_WORDS.length]);
  const uTime = { value: 0 };
  if (ring.length) {
    const cv = document.createElement('canvas');
    cv.width = SAIL_W * 4;
    cv.height = SAIL_H * 2;
    const g2 = cv.getContext('2d')!;
    const fallback = '"Hiragino Maru Gothic ProN", "M PLUS Rounded 1c", sans-serif';
    drawSails(g2, words, fallback);
    const atlas = keep(new THREE.CanvasTexture(cv));
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = 4;
    // the exact glyphs of the chosen face (unicode-range slices) are in before the words are drawn for good: repaint when they have arrived
    void ensureWords(words).then(() => {
      drawSails(g2, words, fallback);
      atlas.needsUpdate = true;
    });
    const SW = YARD_W - 0.15, SH = SW * (SAIL_H / SAIL_W);
    const sg: G[] = ring.map((t, i) => {
      const g = new THREE.PlaneGeometry(SW, SH, 10, 4);
      const uv = g.attributes.uv, p = g.attributes.position;
      const cx = (i % 4) / 4, cy = 1 - Math.floor(i / 4) / 2;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy - 0.5 + uv.getY(k) / 2);
      // billow (out in the middle, more toward the bottom) and a little sag of the free bottom edge
      for (let k = 0; k < p.count; k++) {
        const fx = p.getX(k) / SW + 0.5, fy = 0.5 - p.getY(k) / SH;
        p.setZ(k, 0.3 * Math.sin(Math.PI * fx) * (0.25 + 0.75 * fy) + 0.05 * Math.sin(fx * Math.PI * 5) * fy);
        p.setY(k, p.getY(k) - 0.09 * Math.sin(Math.PI * fx) * fy * fy);
      }
      // the flutter weight (0 at the yard, 1 at the free bottom corners), in the second uv set's x
      const wgt = new Float32Array(p.count);
      for (let k = 0; k < p.count; k++) wgt[k] = 0.5 - p.getY(k) / SH;
      g.setAttribute('aFlut', new THREE.BufferAttribute(wgt, 1));
      g.setAttribute('aCellU', new THREE.BufferAttribute(new Float32Array(p.count).fill(cx), 1));
      g.computeVertexNormals();
      g.applyMatrix4(place(t).multiply(new THREE.Matrix4().makeTranslation(MAST_X + YARD_W / 2 - 0.02, MAST_H - 0.16 - SH / 2, MAST_Z + 0.06)));
      return g;
    });
    const sm = keep(toon({ map: atlas, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }, 'reefsail'));
    const inner = sm.onBeforeCompile;
    sm.onBeforeCompile = (sh, rr) => {
      sh.uniforms.uTime = uTime;
      sh.uniforms.uFlut = { value: CALM ? 0 : 1 };
      sh.vertexShader = 'attribute float aFlut;\nattribute float aCellU;\nvarying float vCellU;\nuniform float uTime;\nuniform float uFlut;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCellU = aCellU;\ntransformed += uFlut * (normal * aFlut * 0.08 * sin(uTime * 2.6 + position.x * 2.1 + position.z * 1.3) + normal * aFlut * aFlut * 0.04 * sin(uTime * 4.1 + position.x * 3.7));',
      );
      // seen from behind, the cloth shows its word the right way round (mirrored within its own atlas cell), never backwards
      sh.fragmentShader = 'varying float vCellU;\n' + sh.fragmentShader.replace(
        '#include <map_fragment>',
        '#ifdef USE_MAP\n  vec2 sailUv = vMapUv;\n  if (!gl_FrontFacing) sailUv.x = 2.0 * vCellU + 0.25 - sailUv.x;\n  diffuseColor *= texture2D(map, sailUv);\n#endif',
      );
      inner?.call(sm, sh, rr);
    };
    const k0 = sm.customProgramCacheKey.bind(sm);
    sm.customProgramCacheKey = () => k0() + 'flut';
    const sail = new THREE.Mesh(keep(mergeGeometries(sg)!), sm);
    sail.frustumCulled = false;
    group.add(sail);
  }
  // the islet bases: the GLB islet instanced (1 draw, + its ink) for the near islands; a 60-triangle sand mound (1 draw) for the islands
  // farther than LOD_FAR from the player (and until the GLB arrives). update() re-sorts them a few times a second (with the tree sort).
  const LOD_FAR = QN('reeflod', 21);
  const mats = ring.map((t) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, ISLET_Y, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (t.uid * 2.3) % 6.28, 0)), new THREE.Vector3(ISLET, ISLET, ISLET)));
  const inst = (geo: G, mat: THREE.Material) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, ring.length));
    im.count = 0;
    im.frustumCulled = false;
    group.add(im);
    return im;
  };
  const mound = new THREE.SphereGeometry(1.32, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  mound.scale(1, 0.38, 1);
  const far = ring.length ? inst(keep(paint(mound, (x, y, z) => mix('#f3e2bd', '#e6c995', 0.5 + 0.5 * Math.sin(x * 4) * Math.cos(z * 3) - y))), vc) : null;
  let near: THREE.InstancedMesh | null = null;
  let last: [number, number] = [0, 1e9];
  const update = (fx: number, fz: number) => {
    last = [fx, fz];
    setLandmarkLod(fx, fz);
    if (!far) return;
    let n = 0, f = 0;
    ring.forEach((t, i) => {
      if (near && Math.hypot(t.x - fx, t.z - fz) < LOD_FAR) near.setMatrixAt(n++, mats[i]);
      else far.setMatrixAt(f++, mats[i]);
    });
    far.count = f;
    far.instanceMatrix.needsUpdate = true;
    if (near) ((near.count = n), (near.instanceMatrix.needsUpdate = true));
  };
  update(0, 1e9);
  // the painted GLBs: their own colours lifted a little (the toon ramp's dark half and the warm sun dulled them), the brush detail on top
  const tex = (m: THREE.Texture | null, key: string) => {
    const mt = keep(toon({ map: m, color: new THREE.Color(Q().get('reefcol') ?? '#fff0f4'), emissive: new THREE.Color('#ffffff'), emissiveMap: m, emissiveIntensity: QN('reeflift', 0.3) }, key));
    look.paint?.(mt, 0.6, key, 0.35);
    wetBand(mt, key);
    return mt;
  };
  if (ring.length)
    void loadGlb(ASSET + 'islet.glb').then((got) => {
      if (!got) return;
      keep(got.geo);
      if (got.map) keep(got.map);
      const im = tex(got.map, 'reefislet');
      if (INK) rimInk(im, 'islet', 0.22);
      near = inst(got.geo, im);
      update(...last);
    });
  // My Island's growth: the house (GLB), the sprout and the added parts live in one group scaled per stage at My Island's centre
  const homeGrp = new THREE.Group();
  let homeMesh: THREE.Mesh | null = null, stageNow = 8;
  const partsList = home ? growthParts() : [];
  const growMesh = new THREE.Mesh(new THREE.BufferGeometry(), vc);
  growMesh.frustumCulled = false;
  const sprout = home ? new THREE.Mesh(keep(sproutGeo()), vc) : null;
  if (sprout) (sprout.frustumCulled = false);
  if (home) {
    homeGrp.position.set(home.x, 0, home.z);
    homeGrp.add(growMesh);
    if (sprout) homeGrp.add(sprout);
    group.add(homeGrp);
  }
  const setHomeStage = (s0: number) => {
    const s = Math.max(0, Math.min(8, Math.round(s0)));
    stageNow = s;
    const k = s === 0 ? 1 : REEF_STAGE_SCALE[s];
    homeGrp.scale.setScalar(k);
    if (homeMesh) homeMesh.visible = s > 0;
    if (sprout) sprout.visible = s === 0;
    const use = partsList.filter((p) => p.stage <= s).map((p) => p.g);
    const old = growMesh.geometry;
    growMesh.geometry = use.length ? mergeGeometries(use)! : new THREE.BufferGeometry();
    old.dispose();
    growMesh.visible = use.length > 0;
    return s === 0 ? 1.2 : HOME_H * k;
  };
  if (home) {
    void loadGlb(ASSET + 'my-island.glb').then((got) => {
      if (!got) return;
      keep(got.geo);
      if (got.map) keep(got.map);
      const hm = tex(got.map, 'reefhome');
      memberTint(hm, homeTint);
      if (INK) rimInk(hm, 'home', 0.2);
      const me = new THREE.Mesh(got.geo, hm);
      me.position.set(0, -0.3 - SINK * 1.2, 0);
      me.rotation.y = HOME_YAW;
      me.scale.set(HOME_H * HOME_FAT, HOME_H, HOME_H * HOME_FAT);
      me.frustumCulled = false;
      me.visible = stageNow > 0;
      homeMesh = me;
      homeGrp.add(me);
    });
  }
  // the foam rings: one flat ring per island at the waterline (8 islets + My Island), one draw; they breathe out and in slowly
  const foamSpots = [...ring.map((t) => ({ x: t.x, z: t.z, r: ISLET * 1.5 })), ...(home ? [{ x: home.x, z: home.z, r: HOME_H * 0.62 }] : [])];
  let foam: THREE.Mesh | null = null;
  if (foamSpots.length) {
    const fg = mergeGeometries(foamSpots.map((f) => new THREE.PlaneGeometry(f.r * 2, f.r * 2).rotateX(-Math.PI / 2).translate(f.x, 0.06, f.z)))!;
    const fm = keep(new THREE.MeshBasicMaterial({ map: keep(foamTex()), transparent: true, depthWrite: false }));
    const prevF = fm.onBeforeCompile;
    fm.onBeforeCompile = (sh, rr) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (vMapUv - 0.5) / (1.0 + 0.04 * sin(uTime * 1.3 + position.x * 0.2)) + 0.5;\n#endif');
      prevF?.call(fm, sh, rr);
    };
    const kf = fm.customProgramCacheKey.bind(fm);
    fm.customProgramCacheKey = () => kf() + 'foam';
    foam = new THREE.Mesh(keep(fg), look.bend ? look.bend(fm, 'reeffoam') : fm);
    foam.frustumCulled = false;
    foam.renderOrder = 1;
  }
  // reduced motion: the islands stand still (the sails' flutter is off too, uFlut)
  const BOB = Q().get('reefbob') === '0' || CALM ? 0 : 0.045;
  return {
    group,
    setHomeTint,
    update,
    doors,
    foam,
    setHomeStage,
    homeStage: () => stageNow,
    homeGrowthTris: () => (growMesh.geometry.attributes.position?.count ?? 0) / 3,
    tick(dt) {
      uTime.value += dt;
      group.position.y = BOB * Math.sin(uTime.value * 0.9);
    },
    dispose() {},
  };
}
