import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex, toon } from '@/components/meadow/look';
import { currentPlanet } from '@/lib/planet/current';
import type { TreeSpot } from '@/lib/meadow/world';

/**
 * Mercury's pastel reef (RULEBOOK R-PLANET-04; design/style-ac/planetmini rounds r71-r73): the Jupiter plaza with the same layout and
 * mechanics, dressed as a reef. My Island (the tall pink conch house, a Tripo GLB) stands where My Tree stands; the 8 oshi islands
 * stand on the ring: one shared islet GLB (instanced) + a small procedural shell landmark each (conch, scallop, cone, nautilus, turban,
 * coral cave, upright clam, sea-glass dome), every one with a round wooden door (all 8 are enterable) and a porthole, and one driftwood
 * mast with a canvas sail showing the oshi word (Jupiter's uchiwa). The ground is the sea: the meadow's ground mesh recoloured
 * (mint shallows) with the sea tile as colour-preserving paint detail (groundTexDir), the cliff lip as sand.
 *
 * Draws: My Island 1, islets 2 (near GLB / far mound LOD), landmarks + masts 1 (merged), sails 1 (one atlas) = 5. Triangles: My Island
 * 5.8k (decimated), islet 780 near / 60 far each, landmarks + masts ~2.1k for all 8, sails 64.
 * Jupiter never calls any of this (isReef() is false), so its meadow is unchanged.
 */
export const isReef = () => currentPlanet().world.style === 'reef';

/** the 8 placeholder oshi words (owner OK 12/19; R-BASE-06: names decided later) */
export const REEF_WORDS = ['弾き語り', 'アニソン', '邦ロック', 'ボカロ', 'ジャズ', 'K-POP', '歌い手', 'クラシック'];
export type ShellKind = 'conch' | 'scallop' | 'cone' | 'nautilus' | 'turban' | 'cave' | 'clam' | 'glass';
export const REEF_SHELLS: ShellKind[] = ['conch', 'scallop', 'cone', 'nautilus', 'turban', 'cave', 'clam', 'glass'];

const ASSET = '/lab/planet/mercury/';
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
/** strip to position + normal + color (so every part merges), painted by fn(local x, y, z) */
function paint(g: G, fn: (x: number, y: number, z: number) => string | THREE.Color): G {
  const ng = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k);
  if (!ng.attributes.normal) ng.computeVertexNormals();
  const p = ng.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const v = fn(p.getX(i), p.getY(i), p.getZ(i));
    c.set(v as THREE.ColorRepresentation);
    a.set([c.r, c.g, c.b], i * 3);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return ng;
}
const solid = (g: G, hex: string) => paint(g, () => hex);
const at = (g: G, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s)));
  g.applyMatrix4(m);
  return g;
};
/** displace a geometry's vertices radially (in xz) by fn(angle, y) and recompute normals */
function wobble(g: G, fn: (a: number, y: number) => number): G {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), k = 1 + fn(Math.atan2(z, x), y);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}
const lathe = (pts: [number, number][], seg = 10) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));

/** the round-topped wooden door with a step and a porthole above it, facing +z, its bottom at y0 on the surface z = zf */
/** the last door built (shell-local): createReefIslands reads it after each shellGeo() to place that island's door tap target */
let lastDoor: { zf: number; y0: number; w: number; h: number } | null = null;
function doorKit(zf: number, y0: number, w = 0.34, h = 0.5, port = true): G[] {
  lastDoor = { zf, y0, w, h };
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, 0);
  sh.lineTo(w / 2, 0);
  sh.lineTo(w / 2, h - w / 2);
  sh.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  sh.lineTo(-w / 2, 0);
  const door = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false, curveSegments: 4 });
  const parts = [
    at(paint(door, (x, y) => (Math.abs(x) < 0.012 || Math.abs(y - h * 0.45) < 0.015 ? '#7a4a28' : '#a8693a')), 0, y0, zf - 0.01),
    at(solid(new THREE.CircleGeometry(0.05, 6), '#5fb3b6'), 0, y0 + h * 0.66, zf + 0.055),
    at(solid(new THREE.CylinderGeometry(w * 0.75, w * 0.8, 0.07, 6, 1, false, 0, Math.PI), '#e9dcc0'), 0, y0 + 0.035, zf + 0.02, 0, -Math.PI / 2),
  ];
  if (port) {
    parts.push(at(solid(new THREE.RingGeometry(0.095, 0.135, 10), '#b07a3e'), 0, y0 + h + 0.2, zf + 0.01));
    parts.push(at(paint(new THREE.CircleGeometry(0.1, 10), (x, y) => (Math.abs(x) < 0.012 || Math.abs(y) < 0.012 ? '#b07a3e' : '#4f9aa6')), 0, y0 + h + 0.2, zf + 0.005));
  }
  return parts;
}

/** one shell landmark, unit-ish (about 1.3 tall), its base at y = 0, its door facing +z */
function shellGeo(kind: ShellKind): G {
  const parts: G[] = [];
  switch (kind) {
    case 'conch': {
      const g = wobble(lathe([[0, 0], [0.62, 0.02], [0.7, 0.3], [0.62, 0.62], [0.44, 0.9], [0.3, 1.12], [0.16, 1.32], [0.05, 1.48], [0, 1.52]], 10), (a, y) => 0.07 * Math.sin(a * 2 + y * 9));
      parts.push(paint(g, (x, y, z) => mix('#f7b6c6', '#f6dc8e', (y - 0.9) * 1.6).lerp(new THREE.Color('#fbe3ea'), 0.25 + 0.25 * Math.sin(Math.atan2(z, x) * 2 + y * 9))));
      parts.push(...doorKit(0.68, 0.06));
      break;
    }
    case 'scallop': {
      const g = new THREE.SphereGeometry(0.75, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
      g.scale(1, 1.25, 0.55);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rib = 1 + 0.05 * Math.cos(Math.atan2(x, Math.max(0.01, y)) * 14);
        p.setXYZ(i, x * rib, y, z * rib);
      }
      g.computeVertexNormals();
      parts.push(paint(g, (x, y) => mix('#f9c79d', '#f4a07a', Math.abs(Math.cos(Math.atan2(x, Math.max(0.01, y)) * 7)) * 0.6 + y * 0.3)));
      parts.push(...doorKit(0.41, 0.04, 0.3, 0.44));
      break;
    }
    case 'cone': {
      const g = lathe([[0, 0], [0.6, 0.02], [0.58, 0.18], [0.4, 0.7], [0.22, 1.15], [0.06, 1.55], [0, 1.6]], 8);
      parts.push(paint(g, (x, y, z) => (Math.sin(x * 11) * Math.sin(y * 13) * Math.sin(z * 9) > 0.35 ? '#c98a5c' : mix('#f6ead2', '#efd6b0', y))));
      parts.push(...doorKit(0.56, 0.04, 0.3, 0.42, false));
      parts.push(at(solid(new THREE.RingGeometry(0.08, 0.115, 10), '#b07a3e'), 0, 0.85, 0.37), at(solid(new THREE.CircleGeometry(0.08, 10), '#4f9aa6'), 0, 0.85, 0.365));
      break;
    }
    case 'nautilus': {
      const g = new THREE.SphereGeometry(0.72, 12, 7);
      g.scale(1, 1, 0.62);
      parts.push(at(paint(g, (x, y) => (Math.sin(Math.atan2(y, x) * 9 + Math.hypot(x, y) * 4) > 0.3 ? '#d99a6c' : '#f6eadb')), 0, 0.68, 0));
      parts.push(at(solid(new THREE.TorusGeometry(0.28, 0.1, 4, 10), '#f6eadb'), 0.18, 0.78, 0.4));
      parts.push(...doorKit(0.43, 0.04, 0.28, 0.36, false));
      break;
    }
    case 'turban': {
      const g = wobble(lathe([[0, 0], [0.72, 0.02], [0.78, 0.3], [0.66, 0.66], [0.42, 0.95], [0.18, 1.12], [0, 1.16]], 10), (a, y) => 0.08 * Math.max(0, Math.sin(a * 8) * Math.sin(y * 10)));
      parts.push(paint(g, (x, y) => mix('#9cc6a5', '#6fa88c', y * 0.8 + 0.15 * Math.sin(x * 20))));
      parts.push(...doorKit(0.75, 0.05));
      break;
    }
    case 'cave': {
      // K-POP (r73 6a): a low coral cave, door under the arch, porthole above, three branch tufts on top
      const g = wobble(new THREE.SphereGeometry(0.8, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), (a, y) => 0.08 * Math.sin(a * 7 + y * 12) * Math.sin(y * 8 + 1));
      g.scale(1.1, 1, 0.9);
      parts.push(paint(g, (x, y, z) => (Math.sin(x * 17) * Math.sin(z * 15) * Math.cos(y * 13) > 0.3 ? '#f5a7a0' : mix('#f6b09a', '#ee8fa0', y))));
      for (const [x, z, s, c] of [[-0.45, 0.1, 0.9, '#f7a88a'], [0.35, -0.2, 1.1, '#f08ab0'], [0.05, -0.35, 0.8, '#f9c08a']] as const) {
        const b = new THREE.CylinderGeometry(0.06, 0.09, 0.5, 5, 1, true);
        parts.push(at(solid(b, c), x, 0.85, z, 0, 0, 0.3 * x, s));
        parts.push(at(solid(new THREE.CylinderGeometry(0.04, 0.06, 0.3, 5, 1, true), c), x + 0.12, 1.0, z, 0, 0, -0.8, s));
      }
      parts.push(...doorKit(0.72, 0.03, 0.32, 0.42));
      break;
    }
    case 'clam': {
      // 歌い手 (r73 7b): an upright pearl clam cottage, the door at its base, a porthole, a pearl beside
      const g = new THREE.SphereGeometry(0.78, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
      g.scale(1, 1.2, 0.6);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rib = 1 + 0.045 * Math.cos(Math.atan2(x, Math.max(0.01, y)) * 12);
        p.setXYZ(i, x * rib, y, z * rib);
      }
      g.computeVertexNormals();
      parts.push(paint(g, (x, y) => mix('#f8eef0', '#dcc9ef', 0.35 + 0.35 * Math.cos(Math.atan2(x, Math.max(0.01, y)) * 6) + y * 0.2)));
      parts.push(at(solid(new THREE.SphereGeometry(0.2, 8, 6), '#f6f1ec'), 0.62, 0.2, 0.3));
      parts.push(...doorKit(0.45, 0.04, 0.3, 0.44));
      break;
    }
    case 'glass': {
      const g = new THREE.IcosahedronGeometry(0.78, 1).toNonIndexed();
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0);
      g.scale(1, 0.95, 1);
      g.computeVertexNormals();
      const glass = ['#bfe9dc', '#cde3f6', '#e6d6f3', '#c9f0e6', '#f3e0ea', '#d8f2d0'];
      let face = 0;
      parts.push(paint(g, () => glass[Math.floor(face++ / 3) % glass.length]));
      parts.push(...doorKit(0.76, 0.03, 0.3, 0.42));
      break;
    }
  }
  return mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)))!;
}

/** triangles of one landmark (+ its mast), for the perf check */
export const shellTris = (k: ShellKind) => (shellGeo(k).attributes.position.count + mastGeo(2.1).attributes.position.count) / 3;

/** a driftwood mast (base at y = 0) */
const mastGeo = (h: number) => {
  const pole = at(solid(new THREE.CylinderGeometry(0.06, 0.08, h, 5, 1, true), '#9b6a3e'), 0, h / 2, 0);
  const yard = at(solid(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 5, 1, true), '#9b6a3e'), 0.72, h - 0.12, 0, 0, 0, Math.PI / 2);
  return mergeGeometries([pole.toNonIndexed(), yard.toNonIndexed()])!;
};

/** the canvas sail atlas: one cream sail per word (4 x 2 cells), soft brown brush hand */
function sailAtlas(words: string[]) {
  const W = 256, H = 160;
  return canvasTex(W * 4, H * 2, (g) => {
    g.clearRect(0, 0, W * 4, H * 2);
    words.forEach((w, i) => {
      const x0 = (i % 4) * W, y0 = Math.floor(i / 4) * H;
      g.save();
      g.translate(x0, y0);
      // the cloth: a gently sagging cream sheet with a darker hem
      g.beginPath();
      g.moveTo(10, 14);
      g.quadraticCurveTo(W / 2, 24, W - 10, 14);
      g.lineTo(W - 18, H - 22);
      g.quadraticCurveTo(W / 2, H - 6, 14, H - 18);
      g.closePath();
      g.fillStyle = '#fbf1da';
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = '#8a5a34';
      g.stroke();
      g.fillStyle = 'rgba(214,190,150,0.35)';
      g.fillRect(14, H - 40, W - 32, 12);
      const fs = w.length > 4 ? 44 : 56;
      g.font = `700 ${fs}px "Kaisei Decol", "Klee One", "Hiragino Maru Gothic ProN", "M PLUS Rounded 1c", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#6b4226';
      g.fillText(w, W / 2, H / 2 + 2, W - 40);
      g.restore();
    });
  });
}

export type ReefIslands = { group: THREE.Group; /** each oshi island's door (world centre and size, flat coordinates): the only way in (MeadowCanvas pick, owner 12/19) */ doors: { uid: number; x: number; y: number; z: number; w: number; h: number }[]; /** the player's spot: near islands get the GLB islet, far ones the mound */ update(fx: number, fz: number): void; dispose(): void };
type Keep = <T extends { dispose(): void }>(x: T) => T;
type LoadGlb = (url: string) => Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null>;

/**
 * Builds My Island + the 8 oshi islands on the meadow's tree spots (home + ring). The GLBs load async (the procedural landmarks and
 * sails show at once); a missing islet GLB falls back to a procedural sand mound.
 */
export function createReefIslands(keep: Keep, trees: TreeSpot[], loadGlb: LoadGlb): ReefIslands {
  const group = new THREE.Group();
  group.name = 'reef';
  const home = trees.find((t) => t.kind === 'home');
  const ring = trees.filter((t) => t.kind === 'ring');
  const ISLET = QN('isletscale', 2.6), TOP = QN('islettop', 0.42), SHELL = QN('shellscale', 2.6), HOME_H = QN('homeh', 11), HOME_YAW = QN('reefyaw', 0);
  const vc = keep(toon({ vertexColors: true }, 'reefvc'));
  // the landmarks + masts, one merged draw; each faces the plaza's start (+z) a little turned toward the centre line
  const yawOf = (t: TreeSpot) => Math.atan2(t.x * 0.4, 20);
  const parts: G[] = [];
  const doors: ReefIslands['doors'] = [];
  ring.forEach((t, i) => {
    const kind = REEF_SHELLS[i % REEF_SHELLS.length];
    const y = ISLET * TOP;
    lastDoor = null;
    const g = shellGeo(kind);
    const M = new THREE.Matrix4().compose(new THREE.Vector3(t.x, y, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawOf(t), 0)), new THREE.Vector3(SHELL, SHELL, SHELL));
    g.applyMatrix4(M);
    const d = lastDoor as { zf: number; y0: number; w: number; h: number } | null;
    if (d) { const c = new THREE.Vector3(0, d.y0 + d.h / 2, d.zf + 0.03).applyMatrix4(M); doors.push({ uid: t.uid, x: c.x, y: c.y, z: c.z, w: d.w * SHELL, h: d.h * SHELL }); }
    parts.push(g);
    const m = mastGeo(2.1);
    m.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(t.x, y, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawOf(t), 0)), new THREE.Vector3(SHELL, SHELL, SHELL)).multiply(new THREE.Matrix4().makeTranslation(-0.95, 0, -0.15)));
    parts.push(m);
  });
  if (parts.length) {
    const lm = new THREE.Mesh(keep(mergeGeometries(parts)!), vc);
    lm.frustumCulled = false;
    group.add(lm);
  }
  // the sails: one atlas, one draw (double-sided cloth on the yard)
  const words = ring.map((t, i) => t.word ?? REEF_WORDS[i % REEF_WORDS.length]);
  if (ring.length) {
    const atlas = keep(sailAtlas(words));
    const sg: G[] = ring.map((t, i) => {
      const g = new THREE.PlaneGeometry(1.4, 0.875, 4, 1);
      const uv = g.attributes.uv, p = g.attributes.position;
      const cx = (i % 4) / 4, cy = 1 - Math.floor(i / 4) / 2;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy - 0.5 + uv.getY(k) / 2);
      // a soft billow
      for (let k = 0; k < p.count; k++) p.setZ(k, 0.08 * Math.sin(((p.getX(k) + 0.7) / 1.4) * Math.PI));
      g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(t.x, ISLET * TOP, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawOf(t), 0)), new THREE.Vector3(SHELL, SHELL, SHELL)).multiply(new THREE.Matrix4().makeTranslation(-0.95 + 0.72, 2.1 - 0.12 - 0.5, -0.13)));
      return g;
    });
    const sail = new THREE.Mesh(keep(mergeGeometries(sg)!), keep(toon({ map: atlas, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }, 'reefsail')));
    sail.frustumCulled = false;
    group.add(sail);
  }
  // the islet bases: the GLB islet instanced (1 draw) for the near islands; a 60-triangle sand mound (1 draw) for the islands farther
  // than LOD_FAR from the player (and until the GLB arrives). update() re-sorts them a few times a second (with the meadow's tree sort).
  const LOD_FAR = QN('reeflod', 25);
  const mats = ring.map((t) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, -0.25, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (t.uid * 2.3) % 6.28, 0)), new THREE.Vector3(ISLET, ISLET, ISLET)));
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
  // the painted GLBs: their own colours lifted a little (the toon ramp's dark half and the warm sun turned the pink conch orange)
  const tex = (m: THREE.Texture | null) => keep(toon({ map: m, color: new THREE.Color(Q().get('reefcol') ?? '#fff0f4'), emissive: new THREE.Color('#ffffff'), emissiveMap: m, emissiveIntensity: QN('reeflift', 0.3) }, 'reefglb'));
  if (ring.length)
    void loadGlb(ASSET + 'islet.glb').then((got) => {
      if (!got) return;
      keep(got.geo);
      if (got.map) keep(got.map);
      near = inst(got.geo, tex(got.map));
      update(...last);
    });
  if (home) {
    void loadGlb(ASSET + 'my-island.glb').then((got) => {
      if (!got) return;
      keep(got.geo);
      if (got.map) keep(got.map);
      const me = new THREE.Mesh(got.geo, tex(got.map));
      me.position.set(home.x, -0.3, home.z);
      me.rotation.y = HOME_YAW;
      me.scale.setScalar(HOME_H);
      me.frustumCulled = false;
      group.add(me);
    });
  }
  return { group, doors, update, dispose() {} };
}
