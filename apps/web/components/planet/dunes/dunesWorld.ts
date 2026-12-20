import { ensureWords, paintWord, wordFontSpec } from '@/components/frame/wordPaint';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from '@/components/meadow/look';
import { currentPlanet } from '@/lib/planet/current';
import { PLANETS } from '@/lib/planet/planets';
import { START, type TreeSpot } from '@/lib/meadow/world';
import type { ReefIslands, ReefLook } from '@/components/planet/reef/reefWorld';

/**
 * Saturn's Ring Dunes (design/spec/planet-saturn.md §1-2; owner 12/19: world A, My Record variant d): the Jupiter plaza with the same layout
 * and mechanics, dressed as sand dunes. マイレコード = a giant vinyl record lying on the sand with the gramophone house at its centre like a
 * spindle (round cottage, round door, a big cream-and-brass horn) and a tonearm boardwalk running to the door. The 8 oshi records = a small
 * record each with a mic cottage on it (8 mic shapes, a round door each, all enterable) and a little mic-flag carrying the oshi word.
 * Everything is procedural (no GLB, no image): vertex colours + the sand tile as colour-preserving paint detail. It returns the same shape
 * as createReefIslands (ReefIslands), so MeadowCanvas drives both the same way. Jupiter never calls any of this (isDunes() is false).
 * Draws: landmarks (records, cottages, poles) 1, flag plates 1, My Record 1 (+ the ring-card sky 1).
 */
export const isDunes = () => currentPlanet().world.style === 'dunes';
export const DUNE_WORDS: readonly string[] = PLANETS.saturn.oshiWords ?? [];
/** the word an oshi record shows on its flag (ring order, as the flags are painted): Showtime's seat word, the record's name */
export const duneWordOf = (trees: readonly TreeSpot[], uid: number): string | null => {
  const ring = trees.filter((t) => t.kind === 'ring');
  const i = ring.findIndex((t) => t.uid === uid);
  return i < 0 ? null : ring[i].word ?? DUNE_WORDS[i % DUNE_WORDS.length];
};
export type MicKind = 'vintage' | 'asmr' | 'boom' | 'stage' | 'headset' | 'condenser' | 'megaphone' | 'recorder';
export const MIC_KINDS: MicKind[] = ['vintage', 'asmr', 'boom', 'stage', 'headset', 'condenser', 'megaphone', 'recorder'];

const CALM = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const Q = () => new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');

// ---- ground and cliff (vertex colours; the sand tile adds the strokes) ------------------------------------------------------------
const SAND = { mid: '#ecd29a', light: '#f7e8c2', deep: '#d9b273', dusk: '#cdb6d6' };
/** the meadow ground mesh as sand: pale butter in the middle, golden toward the rim, long soft dune swells, lilac dusk at the edge */
export function dunesGround(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!col) return;
  const cM = new THREE.Color(SAND.mid), cL = new THREE.Color(SAND.light), cD = new THREE.Color(SAND.deep), cU = new THREE.Color(SAND.dusk), c = new THREE.Color();
  let rMax = 1;
  for (let i = 0; i < pos.count; i++) rMax = Math.max(rMax, Math.hypot(pos.getX(i), pos.getZ(i)));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), f = Math.hypot(x, z) / rMax;
    c.copy(cL).lerp(cD, THREE.MathUtils.smoothstep(f, 0.25, 0.95));
    // wind ripples as broad bands drifting across the plaza
    const swell = Math.sin((x * 0.5 + z * 0.9) * 0.16) * 0.5 + 0.5 * Math.sin((x - z * 0.4) * 0.07 + 1.3);
    c.lerp(cM, 0.25 + 0.3 * swell);
    c.lerp(cU, 0.28 * THREE.MathUtils.smoothstep(f, 0.82, 1.0));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}
/** the cliff: a pale sand lip, then apricot and rose sandstone bands (the island still floats in the cloud sea) */
export function dunesCliff(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!col) return;
  const bands = [[-0.95, '#f4e4bd'], [-2.4, '#efcd9a'], [-4.1, '#e3ac84'], [-6.0, '#cf9484'], [-99, '#a9808e']] as const;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    c.set(bands.find(([b]) => pos.getY(i) >= b)?.[1] ?? '#a9808e');
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

// ---- small geometry helpers ---------------------------------------------------------------------------------------------------------
type G = THREE.BufferGeometry;
type RGB = string | THREE.Color;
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
const solid = (g: G, hex: RGB) => paint(g, () => hex);
const at = (g: G, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s))));
  return g;
};
const mix = (a: RGB, b: RGB, t: number) => new THREE.Color(a as THREE.ColorRepresentation).lerp(new THREE.Color(b as THREE.ColorRepresentation), THREE.MathUtils.clamp(t, 0, 1));
const hash = (x: number, y: number, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const merge = (parts: G[]) => mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)))!;

const CREAM = '#f6e9cb', BRASS = '#d9a441', BRASS_D = '#b9852e', WOOD = '#b57a46', WOOD_D = '#8a5a35', VINYL = '#6a4a3c', VINYL_L = '#86624f', APRICOT = '#f0a878', LILAC = '#bfa6d6', GOLD = '#e8c36a';

// ---- the records ---------------------------------------------------------------------------------------------------------------------------
/**
 * a vinyl record lying on the sand (local origin = its centre, top at y ~ 0.16): a thick rim, `bands` groove rings alternating two browns
 * (the tracks, a pale gap between sets), a label ring (apricot) and a brass spindle. 24 sides, 2 triangles per ring step.
 */
function recordGeo(R: number, bands: number, label: [string, string] = [APRICOT, CREAM]): G {
  const SEG = 24, parts: G[] = [];
  const lab = R * 0.3;
  // the groove bands: annuli from the label out to the rim, alternating browns with a wider pale gap every 3rd ring
  const rings: { r0: number; r1: number; col: string }[] = [];
  const span = (R * 0.94 - lab * 1.1) / bands;
  for (let i = 0; i < bands; i++) {
    const r0 = lab * 1.1 + span * i, gap = i % 3 === 2;
    rings.push({ r0, r1: r0 + span * (gap ? 0.55 : 1), col: i % 2 ? VINYL_L : VINYL });
    if (gap) rings.push({ r0: r0 + span * 0.55, r1: r0 + span, col: '#9a7560' });
  }
  rings.push({ r0: lab * 1.1 + span * bands, r1: R, col: '#7a5646' });
  for (const { r0, r1, col } of rings) parts.push(at(solid(new THREE.RingGeometry(r0, Math.max(r0 + 0.01, r1), SEG, 1), col), 0, 0.16, 0, -Math.PI / 2));
  parts.push(at(solid(new THREE.RingGeometry(lab * 0.28, lab * 1.1, SEG, 1), label[0]), 0, 0.165, 0, -Math.PI / 2));
  parts.push(at(solid(new THREE.RingGeometry(lab * 0.5, lab * 0.62, SEG, 1), label[1]), 0, 0.17, 0, -Math.PI / 2));
  // the thick edge and the underside rim (the record sits in the sand)
  parts.push(at(paint(new THREE.CylinderGeometry(R, R * 0.985, 0.2, SEG, 1, true), (_x, y) => mix('#5a3f33', '#7a5646', (y + 0.1) * 3)), 0, 0.06, 0));
  // brass spindle
  parts.push(at(solid(new THREE.CylinderGeometry(lab * 0.14, lab * 0.14, 0.16, 8), BRASS), 0, 0.24, 0));
  return merge(parts);
}

/** a gramophone horn: a flared lathe from the throat at (0,0,0) rising along +y, the mouth at the top; cream outside, warm inside, a brass lip */
function hornGeo(len: number, mouth: number, tint: RGB = CREAM): G {
  const N = 7, out: THREE.Vector2[] = [], inn: THREE.Vector2[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, r = 0.14 + mouth * Math.pow(t, 2.3);
    out.push(new THREE.Vector2(r, len * t));
    inn.push(new THREE.Vector2(Math.max(0.03, r - 0.07), len * t));
  }
  const prof = [...out, new THREE.Vector2(out[N].x + 0.03, len + 0.04), new THREE.Vector2(inn[N].x, len + 0.04), ...inn.reverse()];
  const g = new THREE.LatheGeometry(prof, 14);
  const c = new THREE.Color();
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i)), t = y / len;
    // the mouth's lip brass, the outside cream / tint, the inside warm brown
    const lip = t > 0.96, inside = r < 0.14 + mouth * Math.pow(Math.max(0, t), 2.3) - 0.04;
    c.set(lip ? BRASS : inside ? '#c98f5e' : mix(tint, '#fff6e0', 0.25 + 0.3 * Math.sin(t * 9) * 0.5 + 0.2));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g.index ? g.toNonIndexed() : g;
}

/** a round door set on the +z side of a cylinder cottage of radius r: arched plank door, brass frame, step; centre at y0 */
function roundDoor(r: number, y0: number, w = 0.9, h = 1.15): G[] {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h - w / 2); sh.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); sh.lineTo(-w / 2, 0);
  const zf = r - 0.02;
  const door = at(paint(new THREE.ShapeGeometry(sh, 6), (x, y) => (Math.abs(((x / w + 0.5) * 3) % 1 - 0.5) > 0.44 ? WOOD_D : mix('#c48a50', '#a9703c', hash(x * 9, y * 3)))), 0, y0, zf + 0.02);
  const frame = at(solid(new THREE.TorusGeometry(w / 2 + 0.05, 0.07, 4, 12, Math.PI), BRASS), 0, y0 + h - w / 2, zf + 0.03);
  const post = (x: number) => at(solid(new THREE.BoxGeometry(0.1, h - w / 2, 0.08), BRASS_D), x, y0 + (h - w / 2) / 2, zf + 0.03);
  const step = at(solid(new THREE.CylinderGeometry(w * 0.7, w * 0.8, 0.12, 8, 1, false, 0, Math.PI), '#efe0bc'), 0, y0 + 0.06, zf + 0.05, 0, -Math.PI / 2);
  const knob = at(solid(new THREE.SphereGeometry(0.05, 5, 4), '#fff1c8'), w * 0.28, y0 + h * 0.45, zf + 0.07);
  return [door, frame, post(-w / 2 - 0.02), post(w / 2 + 0.02), step, knob];
}

/** the cottage under every mic: a round hut (cream wall, apricot band, honey roof ring) of radius r and height h, its door on +z */
function hut(r: number, h: number, roof = GOLD): G[] {
  const wall = at(paint(new THREE.CylinderGeometry(r, r * 1.04, h, 12, 1, true), (_x, y) => (y > h * 0.12 && y < h * 0.3 ? APRICOT : mix(CREAM, '#ead7b0', hash(Math.floor(_x * 4), Math.floor(y * 6))))), 0, h / 2, 0);
  const cap = at(solid(new THREE.CylinderGeometry(r * 1.12, r * 1.1, 0.14, 12), roof), 0, h + 0.05, 0);
  const top = at(solid(new THREE.CircleGeometry(r * 1.1, 12), CREAM), 0, h + 0.13, 0, -Math.PI / 2);
  const wind = at(solid(new THREE.TorusGeometry(0.2, 0.05, 4, 10), BRASS), -r * 0.62, h * 0.72, r * 0.78, 0, -0.65, 0);
  const glass = at(solid(new THREE.CircleGeometry(0.17, 8), '#bfe0e4'), -r * 0.62, h * 0.72, r * 0.78 - 0.005, 0, -0.65, 0);
  return [wall, cap, top, wind, glass, ...roundDoor(r, 0.02)];
}

/** the 8 mic landmarks: a hut with the mic shape standing on it (about 3.6 tall, its door facing +z) */
export function micGeo(kind: MicKind): { geo: G; door: { y: number; z: number; w: number; h: number } } {
  const r = 1.15, h = 1.5, top = h + 0.14;
  const parts = hut(r, h);
  const grille = (x: number, y: number, z: number) => mix('#f4e3b8', '#d7bd86', 0.5 + 0.5 * Math.sin((x + y + z) * 14));
  const ball = (rad: number, y: number, x = 0) => [at(paint(new THREE.SphereGeometry(rad, 10, 7), grille), x, y, 0), at(solid(new THREE.TorusGeometry(rad * 1.0, 0.045, 4, 14), BRASS), x, y, 0, Math.PI / 2)];
  const stem = (y0: number, y1: number, rad = 0.09, x = 0, z = 0) => at(solid(new THREE.CylinderGeometry(rad, rad * 1.15, y1 - y0, 6), BRASS_D), x, (y0 + y1) / 2, z);
  switch (kind) {
    case 'vintage': // ribbon mic: a tall rounded drum with slit stripes, in a ring yoke
      parts.push(at(paint(new THREE.CylinderGeometry(0.62, 0.62, 1.7, 10, 1), (x, y, z) => (Math.abs(((y + 0.85) * 6) % 1 - 0.5) > 0.38 ? '#a97d4b' : grille(x, y, z))), 0, top + 0.95, 0));
      parts.push(at(paint(new THREE.SphereGeometry(0.62, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), grille), 0, top + 1.8, 0));
      parts.push(at(solid(new THREE.TorusGeometry(0.78, 0.07, 4, 14), BRASS), 0, top + 0.95, 0, 0, Math.PI / 2, 0));
      break;
    case 'asmr': // two ball ears on a short bar (the binaural pair)
      parts.push(stem(top, top + 0.55), at(solid(new THREE.BoxGeometry(1.9, 0.12, 0.12), BRASS_D), 0, top + 0.55, 0), ...ball(0.58, top + 1.05, -0.78), ...ball(0.58, top + 1.05, 0.78));
      break;
    case 'boom': // fluffy windscreen capsule on a boom pole
      parts.push(at(paint(new THREE.CapsuleGeometry(0.5, 1.4, 4, 10), (x, y, z) => mix('#efe2c8', '#d9c4a0', hash(Math.floor(x * 7), Math.floor(y * 7), Math.floor(z * 7)))), 0, top + 1.1, 0, 0, 0, Math.PI / 2 * 0.0),
        at(solid(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5), BRASS_D), 0.4, top + 1.1, 0.2, 0, 0, 1.1));
      break;
    case 'stage': // a mic stand: tripod feet, pole, a ball head with a clip
      parts.push(stem(top, top + 1.6), ...ball(0.55, top + 1.95), at(solid(new THREE.CylinderGeometry(0.5, 0.7, 0.1, 8), BRASS_D), 0, top + 0.05, 0));
      break;
    case 'headset': // an arch band over the hut with an ear cup each side and a boom mic
      parts.push(at(solid(new THREE.TorusGeometry(1.0, 0.1, 5, 14, Math.PI), BRASS), 0, top + 0.45, 0, 0, 0, 0), ...[-1, 1].map((s) => at(solid(new THREE.SphereGeometry(0.42, 8, 6), '#e9b79a'), s * 1.0, top + 0.5, 0, 0, 0, 0, [0.7, 1, 1])),
        at(solid(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 5), BRASS_D), 0.78, top + 0.15, 0.4, 0.7, 0, 0.6), at(solid(new THREE.SphereGeometry(0.15, 6, 5), '#fff1c8'), 0.66, top - 0.2, 0.75));
      break;
    case 'condenser': // a big round-diaphragm mic in a shock-mount ring, with a pop filter disc
      parts.push(stem(top, top + 0.5), at(paint(new THREE.CylinderGeometry(0.72, 0.72, 1.2, 12), grille), 0, top + 1.1, 0), at(solid(new THREE.TorusGeometry(0.9, 0.06, 4, 16), BRASS), 0, top + 1.1, 0, Math.PI / 2 * 0 + 0, Math.PI / 2, 0), at(solid(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 12), '#f3ead8'), 0, top + 1.1, 0.9, Math.PI / 2),
        at(solid(new THREE.TorusGeometry(0.62, 0.05, 4, 14), BRASS), 0, top + 1.1, 0.9));
      break;
    case 'megaphone': // a cone horn on a post, mouth to the plaza
      parts.push(at(hornGeo(1.7, 0.55, '#f4d6b8'), 0, top + 0.1, 0, Math.PI / 2 * 0.62), stem(top, top + 0.5));
      break;
    case 'recorder': // a hand recorder: a rounded slab with two reels and a red-gold button
      parts.push(at(solid(new THREE.BoxGeometry(1.6, 1.5, 0.6, 1, 1, 1), '#f1d8b6'), 0, top + 0.8, 0), ...[-0.4, 0.4].map((x) => at(solid(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 10), '#a97d4b'), x, top + 1.05, 0.34, Math.PI / 2)), at(solid(new THREE.CircleGeometry(0.12, 8), '#e98a6e'), 0, top + 0.45, 0.31), at(paint(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 6), grille), 0, top + 1.8, 0));
      break;
  }
  return { geo: merge(parts), door: { y: 0.02 + 1.15 / 2, z: r - 0.02, w: 0.9, h: 1.15 } };
}
export const micTris = (k: MicKind) => micGeo(k).geo.attributes.position.count / 3;

/** the tonearm boardwalk from the record's rim to the house door (+z), with the tonearm's head shell at the outer end; planks lightly curved */
function boardwalk(z0: number, z1: number): G[] {
  const parts: G[] = [];
  const n = Math.max(3, Math.round((z1 - z0) / 0.75));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), z = z0 + (z1 - z0) * t, x = Math.sin(t * Math.PI) * 0.55;
    parts.push(at(paint(new THREE.BoxGeometry(1.55, 0.1, 0.62), (px, _y, pz) => mix(WOOD, '#c89458', hash(Math.floor(px * 4 + i), Math.floor(pz * 5)))), x, 0.22, z, 0, -0.12 * Math.cos(t * Math.PI), 0));
  }
  const xe = Math.sin(1 * Math.PI) * 0.55;
  parts.push(at(solid(new THREE.BoxGeometry(0.7, 0.18, 0.55), BRASS), xe, 0.3, z1 + 0.5), at(solid(new THREE.ConeGeometry(0.1, 0.34, 5), '#4a3a34'), xe, 0.14, z1 + 0.86, Math.PI));
  parts.push(at(solid(new THREE.CylinderGeometry(0.22, 0.26, 0.9, 8), BRASS_D), 1.6, 0.5, z1 - 1.3), at(solid(new THREE.SphereGeometry(0.28, 6, 5), BRASS), 1.6, 1.0, z1 - 1.3));
  return parts;
}

/** one growth stage of My Record: the record, the boardwalk, the gramophone house, horn(s), a ring arch at the top (stages 0..8; stage 0 = a small single with a horn sprout) */
export const HOME_STAGE_R = [2.4, 4.4, 4.9, 5.4, 6.8, 7.4, 8.0, 9.4, 10.2];
const HOME_STAGE_HOUSE = [0, 0.55, 0.6, 0.66, 0.78, 0.84, 0.9, 0.96, 1];
export const HOME_H = 7.6;
export function homeGeo(stage: number, roof: RGB = GOLD): G {
  const s = Math.max(0, Math.min(8, Math.round(stage)));
  const R = HOME_STAGE_R[s], k = HOME_STAGE_HOUSE[s];
  const parts: G[] = [recordGeo(R, 2 + s, s >= 4 ? [APRICOT, CREAM] : [LILAC, CREAM])];
  if (s === 0) {
    // a little horn sprout standing on the single's label
    parts.push(at(solid(new THREE.CylinderGeometry(0.14, 0.18, 0.5, 6), BRASS_D), 0, 0.45, 0), at(hornGeo(1.1, 0.42), 0, 0.55, 0, 0.35, 0, -0.5), ...boardwalk(1.3, R - 0.4).slice(0, 2));
    return merge(parts);
  }
  const r = 2.0 * k, h = 2.6 * k;
  const house: G[] = [];
  const wall = at(paint(new THREE.CylinderGeometry(r, r * 1.05, h, 14, 1, true), (x, y) => (y > h * 0.1 && y < h * 0.24 ? APRICOT : mix(CREAM, '#ead7b0', hash(Math.floor(x * 3), Math.floor(y * 5))))), 0, 0.2 + h / 2, 0);
  house.push(wall);
  house.push(at(paint(new THREE.ConeGeometry(r * 1.2, 1.5 * k, 14), (_x, y) => mix(roof, mix(roof, '#ffffff', 0.35), (y + 0.75 * k) / (1.5 * k))), 0, 0.2 + h + 0.7 * k, 0));
  house.push(at(solid(new THREE.SphereGeometry(0.14 * k + 0.05, 6, 5), BRASS), 0, 0.2 + h + 1.5 * k + 0.05, 0));
  house.push(...roundDoor(r, 0.22, 1.1 * k + 0.3, 1.5 * k + 0.35));
  for (const a of [-0.9, 0.9]) house.push(at(solid(new THREE.TorusGeometry(0.3 * k + 0.05, 0.07, 4, 10), BRASS), Math.sin(a) * r * 0.86, 0.2 + h * 0.62, Math.cos(a) * r * 0.86, 0, a, 0), at(solid(new THREE.CircleGeometry(0.27 * k + 0.05, 8), '#bfe0e4'), Math.sin(a) * (r * 0.86 - 0.01), 0.2 + h * 0.62, Math.cos(a) * (r * 0.86 - 0.01), 0, a, 0));
  // the big horn: from the roof's peak, leaning left and toward the plaza, its mouth open to the viewer (a gramophone, not a sail)
  const hl = (3.0 + 0.4 * (s >= 7 ? 1 : 0)) * (0.55 + 0.45 * k);
  house.push(at(hornGeo(hl, 1.35 * (0.6 + 0.4 * k), '#f7ecd2'), -r * 0.25, 0.2 + h + 0.9 * k, -r * 0.1, 0.95, 0.0, 0.55));
  if (s >= 4) house.push(at(hornGeo(hl * 0.68, 0.95, '#f3dfc0'), r * 0.25, 0.2 + h + 0.7 * k, -r * 0.2, 0.8, 0, -0.7));
  // the ring arch (Saturn's ring seen edge-on, standing behind the house; stages 7-8)
  if (s >= 7) house.push(at(solid(new THREE.TorusGeometry(r * 2.5, 0.16, 5, 24, Math.PI), BRASS), 0, 0.2, -r * 0.9), at(solid(new THREE.TorusGeometry(r * 2.5 + 0.5, 0.1, 4, 24, Math.PI), '#f1cf8c'), 0, 0.2, -r * 0.9));
  parts.push(...house, ...boardwalk(r + 0.9, R - 0.5));
  return merge(parts);
}
export const homeTris = (stage: number) => homeGeo(stage).attributes.position.count / 3;

// ---- the flags (the oshi word on a small wooden plate hung from a mic-stand arm) ---------------------------------------------
const FLAG_W = 512, FLAG_H = 256;
const FLAG_X = 2.05, FLAG_Z = 0.9, FLAG_POLE = 3.4;
function drawFlags(g: CanvasRenderingContext2D, words: string[]) {
  g.clearRect(0, 0, FLAG_W * 4, FLAG_H * 2);
  words.forEach((w, i) => {
    const x0 = (i % 4) * FLAG_W, y0 = Math.floor(i / 4) * FLAG_H;
    g.save();
    g.translate(x0, y0);
    const rr = (x: number, y: number, ww: number, hh: number, r: number) => { g.beginPath(); g.roundRect(x, y, ww, hh, r); };
    rr(20, 34, FLAG_W - 40, FLAG_H - 60, 46);
    const gr = g.createLinearGradient(0, 34, 0, FLAG_H - 26);
    gr.addColorStop(0, '#fff2d4'); gr.addColorStop(1, '#f2dbaa');
    g.fillStyle = gr; g.fill();
    g.lineWidth = 8; g.strokeStyle = '#b57a46'; g.stroke();
    g.lineWidth = 3; g.strokeStyle = 'rgba(181,122,70,0.5)'; rr(34, 48, FLAG_W - 68, FLAG_H - 88, 34); g.stroke();
    // the hook loops on top
    g.fillStyle = '#d9a441';
    for (const tx of [96, FLAG_W - 96]) { g.beginPath(); g.arc(tx, 30, 12, 0, Math.PI * 2); g.fill(); }
    let fs = Math.min(120, Math.floor((FLAG_W - 110) / Math.max(1.6, w.length * 0.95)));
    g.font = wordFontSpec(fs);
    while (g.measureText(w).width > FLAG_W - 110 && fs > 36) g.font = wordFontSpec((fs -= 4));
    g.save();
    g.translate(FLAG_W / 2, FLAG_H / 2 + 8);
    paintWord(g, [w], fs, () => 8, { ink: '#5b3a22', seed: w.length * 11 + fs });
    g.restore();
    g.restore();
  });
}
const flagPole = (): G => merge([
  at(solid(new THREE.CylinderGeometry(0.05, 0.07, FLAG_POLE, 5), WOOD_D), 0, FLAG_POLE / 2, 0),
  at(solid(new THREE.BoxGeometry(1.15, 0.07, 0.07), BRASS_D), 0.55, FLAG_POLE - 0.1, 0),
  at(solid(new THREE.SphereGeometry(0.1, 5, 4), BRASS), 0, FLAG_POLE + 0.02, 0),
  at(solid(new THREE.CylinderGeometry(0.2, 0.28, 0.1, 6), BRASS_D), 0, 0.05, 0),
]);

type Keep = <T extends { dispose(): void }>(x: T) => T;
type LoadGlb = (url: string) => Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null>;

/**
 * Builds My Record + the 8 oshi records on the meadow's tree spots (home + ring). Nothing loads: it is all procedural, so it shows at once.
 * The same surface as createReefIslands.
 */
export function createDunes(keep: Keep, trees: TreeSpot[], _loadGlb: LoadGlb, look: ReefLook = {}): ReefIslands {
  void _loadGlb;
  const group = new THREE.Group();
  group.name = 'dunes';
  const home = trees.find((t) => t.kind === 'home');
  const ring = trees.filter((t) => t.kind === 'ring');
  const SC = 1.9; // an oshi record + its mic hut, scaled to read from the plaza's far edge
  const RECORD_R = 3.1;
  const vc = keep(toon({ vertexColors: true }, 'dunesvc'));
  look.paint?.(vc, 2.4, 'dunesvc', 0.16);
  const yawOf = (t: TreeSpot) => Math.atan2(START.x - t.x, START.z - t.z);
  const place = (t: TreeSpot, dx = 0, dz = 0, s = SC) => new THREE.Matrix4().compose(new THREE.Vector3(t.x, 0, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawOf(t), 0)), new THREE.Vector3(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(dx, 0, dz));
  const doors: ReefIslands['doors'] = [];
  const parts: G[] = [];
  const labels: [string, string][] = [[LILAC, CREAM], [APRICOT, CREAM], ['#a8d6c6', CREAM], [GOLD, CREAM]];
  ring.forEach((t, i) => {
    const kind = MIC_KINDS[i % MIC_KINDS.length], m = micGeo(kind);
    const mat = place(t);
    parts.push(recordGeo(RECORD_R, 4, labels[i % labels.length]).applyMatrix4(mat), m.geo.applyMatrix4(mat), flagPole().applyMatrix4(place(t, FLAG_X, FLAG_Z)));
    const dp = new THREE.Vector3(0, m.door.y, m.door.z).applyMatrix4(mat);
    doors.push({ uid: t.uid, x: dp.x, y: dp.y, z: dp.z, w: m.door.w * SC, h: m.door.h * SC });
  });
  if (ring.length) {
    const lm = new THREE.Mesh(keep(merge(parts)), vc);
    lm.frustumCulled = false;
    group.add(lm);
  }
  // the flags: one atlas, one draw (a plate hung at the end of each pole's arm), a slow sway in the vertex shader
  const words = ring.map((t, i) => t.word ?? DUNE_WORDS[i % DUNE_WORDS.length]);
  const uTime = { value: 0 };
  if (ring.length) {
    const cv = document.createElement('canvas');
    cv.width = FLAG_W * 4;
    cv.height = FLAG_H * 2;
    const g2 = cv.getContext('2d')!;
    drawFlags(g2, words);
    const atlas = keep(new THREE.CanvasTexture(cv));
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = 4;
    void ensureWords(words).then(() => { drawFlags(g2, words); atlas.needsUpdate = true; });
    const PW = 1.35, PH = PW * (FLAG_H / FLAG_W);
    const pg: G[] = ring.map((t, i) => {
      const g = new THREE.PlaneGeometry(PW, PH, 4, 2);
      const uv = g.attributes.uv, p = g.attributes.position;
      const cx = (i % 4) / 4, cy = 1 - Math.floor(i / 4) / 2;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy - 0.5 + uv.getY(k) / 2);
      const wgt = new Float32Array(p.count);
      for (let k = 0; k < p.count; k++) wgt[k] = 0.5 - p.getY(k) / PH;
      g.setAttribute('aFlut', new THREE.BufferAttribute(wgt, 1));
      g.setAttribute('aCellU', new THREE.BufferAttribute(new Float32Array(p.count).fill(cx), 1));
      g.computeVertexNormals();
      g.applyMatrix4(place(t, FLAG_X + 0.55, FLAG_Z + 0.08).multiply(new THREE.Matrix4().makeTranslation(0, FLAG_POLE - 0.18 - PH / 2, 0)));
      return g;
    });
    const sm = keep(toon({ map: atlas, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }, 'dunesflag'));
    const inner = sm.onBeforeCompile;
    sm.onBeforeCompile = (sh, rr) => {
      sh.uniforms.uTime = uTime;
      sh.uniforms.uFlut = { value: CALM ? 0 : 1 };
      sh.vertexShader = 'attribute float aFlut;\nattribute float aCellU;\nvarying float vCellU;\nuniform float uTime;\nuniform float uFlut;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCellU = aCellU;\ntransformed += uFlut * normal * aFlut * 0.05 * sin(uTime * 1.9 + position.x * 2.1 + position.y * 1.3);',
      );
      // seen from behind, the plate shows its word the right way round (mirrored within its own atlas cell), never backwards
      sh.fragmentShader = 'varying float vCellU;\n' + sh.fragmentShader.replace(
        '#include <map_fragment>',
        '#ifdef USE_MAP\n  vec2 flagUv = vMapUv;\n  if (!gl_FrontFacing) flagUv.x = 2.0 * vCellU + 0.25 - flagUv.x;\n  diffuseColor *= texture2D(map, flagUv);\n#endif',
      );
      inner?.call(sm, sh, rr);
    };
    const k0 = sm.customProgramCacheKey.bind(sm);
    sm.customProgramCacheKey = () => k0() + 'dflag';
    const plates = new THREE.Mesh(keep(merge(pg)), sm);
    plates.frustumCulled = false;
    group.add(plates);
  }
  // My Record: one geometry rebuilt per growth stage (small: a few hundred to ~2.5k triangles), the roof in the host's member colour
  let stageNow = 8, roof: THREE.Color = new THREE.Color(GOLD), tintHex: string | null = look.homeTint ?? null;
  const homeMesh = new THREE.Mesh(new THREE.BufferGeometry(), vc);
  homeMesh.frustumCulled = false;
  const rebuild = () => {
    const old = homeMesh.geometry;
    homeMesh.geometry = homeGeo(stageNow, roof);
    old.dispose();
  };
  const setHomeTint = (hex: string | null) => {
    if (hex === tintHex && stageNow !== 8) return;
    tintHex = hex;
    roof = hex ? mix(GOLD, hex, 0.7) : new THREE.Color(GOLD);
    rebuild();
  };
  if (home) {
    homeMesh.position.set(home.x, 0, home.z);
    // the house's door faces the plaza's start (the player comes from +z)
    homeMesh.rotation.y = Math.atan2(START.x - home.x, START.z - home.z);
    group.add(homeMesh);
    roof = tintHex ? mix(GOLD, tintHex, 0.7) : new THREE.Color(GOLD);
    rebuild();
  }
  const setHomeStage = (s0: number) => {
    stageNow = Math.max(0, Math.min(8, Math.round(s0)));
    if (home) rebuild();
    return stageNow === 0 ? 1.4 : HOME_H * HOME_STAGE_HOUSE[stageNow];
  };
  void Q;
  return {
    group,
    setHomeTint,
    update() {},
    doors,
    foam: null,
    setHomeStage,
    homeStage: () => stageNow,
    homeGrowthTris: () => (homeMesh.geometry.attributes.position?.count ?? 0) / 3,
    tick(dt) { uTime.value += dt; },
    dispose() {},
  };
}
