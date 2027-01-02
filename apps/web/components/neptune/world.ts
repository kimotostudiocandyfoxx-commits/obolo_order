import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bend, BEND } from '@/components/meadow/look';
import { ALL_SITES, BUBBLE, GLOBE, MY_SITE, NEPTUNE_GENRES, NOOK, OSHI_SITES, PIECES_AT, ROOMS, SEA, type GrowthPiece, type Site } from '@/lib/neptune/config';
import { type GlbKind, ATLAS, GLB_FROM, LOD_NEAR, LOD_TRIS, OSHI_BUILDING, SKINS, createAtlas, glbMaterial, glbOn, loadNeptuneGlb, placeInAtlas, simplifiedGeometry } from './glb';
import { bendDrop, dipOf, groundHeight, siteAt } from '@/lib/neptune/terrain';
import { coverCell, type Floating } from '@/lib/neptune/around';
import { loadClosedShell } from './closedShell';
import { shellPaletteOf } from '@/lib/neptune/work';
import { particleAt } from '@/lib/neptune/sea';
import { neptuneSettings, neptuneTier } from '@/lib/neptune/tier';
import type { QualityTier } from '@/lib/perf/qualityTier';

/**
 * The world of Neptune, procedural stand-ins (¥0): a dreamy soft-pastel sea. A sandy floor with the 9 hollows cut in (ONE displaced grid), a water-gradient sky dome, kelp and coral (2 instanced meshes), rising bubbles and sea-snow (2 Points),
 * MY BUBBLE as a translucent soap bubble with a door, shelves of game cartridges and an arcade cabinet inside (grows 0..8), 8 oshi bubbles (ONE merged inner mesh + ONE merged shell), friends' / own 88 h games as pearl capsules (2 instanced meshes).
 * The ground is a small SPHERE-style planet: every world material is patched with the SHARED globe bend (components/meadow/look.ts `bend`), the scene sets BEND.uBend / uFocus. STAND-INS ONLY: the real look comes from the concept rounds.
 * No glow, no post-process, no textures except two tiny canvas dots.
 */
const PINK = new THREE.Color('#f7dce3');
const mul = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const C = { floor: new THREE.Color('#f4ece0'), sand: new THREE.Color('#f8edd6'), shade: new THREE.Color('#c6dcec'), mint: new THREE.Color('#d2f1e8'), wood: new THREE.Color('#8b6a66'), lamp: new THREE.Color('#f7d98a'), cream: new THREE.Color('#fbf5ea'), flag: new THREE.Color('#f09ab4'), shell: new THREE.Color('#f6dcd8'), coral: new THREE.Color('#f2a08f'), kelp: new THREE.Color('#7fc9b0'), screen: new THREE.Color('#9fd8f0') };
const CART = ['#b9a6dd', '#f0a8bd', '#8fb4e3', '#f3cf7a', '#9fd4b8', '#e9b7a0', '#a8a0d8'].map((c) => new THREE.Color(c));

export type NeptuneWorld = { glb(): { bubble: boolean; oshi: number }; setFloating(items: readonly Floating[], o?: { hide?: string | null; t?: number }): void; scene: THREE.Scene; fog: THREE.Fog; stage: number; tier: QualityTier; setStage(n: number): void; update(t: number, camera: THREE.Camera, reduced: boolean, focus: { x: number; z: number }): void; tris(): number; dispose(): void };

function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color, yaw = 0): THREE.BufferGeometry { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(0, h / 2, 0); g.rotateY(yaw); g.translate(x, y, z); return paint(g, c); }
function cyl(r: number, h: number, x: number, y: number, z: number, c: THREE.Color, rotX = 0, seg = 12): THREE.BufferGeometry { const g = new THREE.CylinderGeometry(r, r, h, seg).toNonIndexed(); g.rotateX(rotX); g.translate(x, y, z); return paint(g, c); }
function ball(r: number, x: number, y: number, z: number, c: THREE.Color, seg = 12): THREE.BufferGeometry { const g = new THREE.SphereGeometry(r, seg, 8).toNonIndexed(); g.translate(x, y, z); return paint(g, c); }
const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => { const g = mergeGeometries(parts, false)!; g.computeVertexNormals(); return g; };
const lambert = (key: string, o: THREE.MeshLambertMaterialParameters = {}) => bend(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), key);
const shellMat = (key: string) => lambert(key, { transparent: true, opacity: 0.32, depthWrite: false });

/** My Bubble at a stage, the STACKED BUBBLE TOWER: { inner: solid things (sand mound, shell base, door, steps, spiral stair, shelves of cartridges and an arcade cabinet inside each room, lamps, posts, flag), shell: the translucent pearly skins, one sphere per room that exists } */
export function buildBubble(stage: number): { inner: THREE.BufferGeometry; shell: THREE.BufferGeometry } {
  const has = (p: GrowthPiece) => PIECES_AT[Math.max(0, Math.min(8, stage))].includes(p); const I: THREE.BufferGeometry[] = [], S: THREE.BufferGeometry[] = [];
  const mound = new THREE.SphereGeometry(2.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); mound.scale(1.4, 0.22, 1.4); I.push(paint(mound, C.sand));
  const shellTint = new THREE.Color('#d8f0ee');
  if (!has('body')) { S.push(paint(new THREE.SphereGeometry(0.8, 14, 10).toNonIndexed().translate(0, 0.9, 0), shellTint)); I.push(ball(0.22, 0, 0.55, 0, C.lamp, 8)); return { inner: merge(I), shell: merge(S) }; }
  const base = new THREE.CylinderGeometry(2.3, 2.6, 0.4, 16).toNonIndexed(); base.translate(0, 0.2, 0); I.push(paint(base, C.shell));
  let n = 0;
  for (const rm of ROOMS) {
    if (!has(rm.piece)) continue;
    S.push(paint(new THREE.SphereGeometry(rm.r, 20, 14).toNonIndexed().translate(rm.x, rm.y, rm.z), shellTint));
    I.push(cyl(rm.r * 0.72, 0.16, rm.x, rm.y - rm.r * 0.55, rm.z, C.floor, 0, 16)); // the round floor plate of the room
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + n; const rr = rm.r * 0.55; if (Math.cos(a) > 0.75 && rm === ROOMS[0]) continue; I.push(box(0.4, 0.55, 0.26, rm.x + Math.sin(a) * rr, rm.y - rm.r * 0.5 + (i % 2) * 0.7, rm.z + Math.cos(a) * rr, CART[(i + n) % CART.length], a)); }
    I.push(box(0.7, 1.2, 0.6, rm.x, rm.y - rm.r * 0.5, rm.z - rm.r * 0.4, new THREE.Color('#a8a0d8'))); I.push(box(0.46, 0.4, 0.05, rm.x, rm.y - rm.r * 0.5 + 0.6, rm.z - rm.r * 0.4 + 0.32, C.screen)); n += 2;
  }
  const A = ROOMS[0];
  if (has('door')) { const dz = A.r * 0.78; I.push(box(1.3, 1.9, 0.3, 0, 0.4, dz, C.wood)); I.push(cyl(0.65, 0.3, 0, 2.3, dz + 0.02, C.wood, Math.PI / 2)); for (let s = 0; s < 2; s++) I.push(box(2.6 - s * 0.4, 0.25, 1.0, 0, 0.1 + s * 0.22, dz + 0.9 - s * 0.55, C.cream)); I.push(box(0.14, 1.5, 0.14, 1.5, 0.4, dz + 0.4, C.wood)); I.push(ball(0.22, 1.5, 2.1, dz + 0.4, C.lamp, 8)); }
  if (has('windows')) for (const rm of ROOMS) if (has(rm.piece)) I.push(cyl(0.3, 0.2, rm.x + Math.sin(0.9 + rm.x) * rm.r * 0.92, rm.y + rm.r * 0.25, rm.z + Math.cos(0.9 + rm.x) * rm.r * 0.92, C.lamp, Math.PI / 2));
  if (has('balcony')) { // the spiral stair up the right side to the middle room
    const B = ROOMS[1]; for (let i = 0; i < 13; i++) { const f = i / 12, a = 0.15 + f * 1.5, R = 3.1 + f * 0.3; I.push(box(1.0, 0.16, 0.6, Math.sin(a) * R, 0.2 + f * (B.y - B.r * 0.5), Math.cos(a) * R, C.cream, a)); if (i % 3 === 0) I.push(box(0.1, 0.8, 0.1, Math.sin(a) * (R + 0.55), 0.4 + f * (B.y - B.r * 0.5), Math.cos(a) * (R + 0.55), C.lamp)); }
  }
  if (has('lanterns')) for (const [lx, lz] of [[-3.4, 3.8], [3.6, 3.4], [-3.8, -2.4], [4.0, -2.6]] as const) { I.push(box(0.16, 1.7, 0.16, lx, 0, lz, C.wood)); I.push(ball(0.3, lx, 1.95, lz, C.lamp, 8)); I.push(box(0.14, 1.2, 0.05, lx + 0.4, 0.6, lz, C.flag)); }
  if (has('crown')) { const T = ROOMS[2], top = T.y + T.r; I.push(box(0.1, 1.4, 0.1, T.x, top - 0.1, T.z, C.wood)); I.push(box(1.1, 0.6, 0.05, T.x + 0.6, top + 0.8, T.z, C.flag)); I.push(ball(0.3, T.x, top + 1.5, T.z, C.lamp, 8)); }
  return { inner: merge(I), shell: merge(S) };
}
/** the 8 oshi bubbles: a small bubble in the genre colour, a round door, a lamp, a coral bench and a few cartridges / a hint of the genre inside. inner + shell, each ONE merged geometry */
export function buildOshi(sites: readonly Site[] = OSHI_SITES): { inner: THREE.BufferGeometry; shell: THREE.BufferGeometry } {
  const I: THREE.BufferGeometry[] = [], S: THREE.BufferGeometry[] = [];
  if (!sites.length) { const z = () => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(9), 3)); return { inner: z(), shell: z() }; }
  for (const s of sites) {
    const col = new THREE.Color(NEPTUNE_GENRES.find((g) => g.id === s.genre)!.hex); const y0 = groundHeight(s.cx, s.cz); const at = (g: THREE.BufferGeometry) => { g.translate(s.cx, y0, s.cz); I.push(g); };
    const tint = col.clone().lerp(new THREE.Color('#ffffff'), 0.55); const sh = paint(new THREE.SphereGeometry(2.2, 16, 12).toNonIndexed().translate(0, 2.3, 0), tint); sh.translate(s.cx, y0, s.cz); S.push(sh);
    const sb = paint(new THREE.CylinderGeometry(1.7, 2.0, 0.4, 12).toNonIndexed().translate(0, 0.2, 0), C.shell); sb.translate(s.cx, y0, s.cz); I.push(sb);
    at(box(0.9, 1.4, 0.2, 0, 0.3, 1.75, C.wood)); at(ball(0.28, -0.9, 1.7, 1.55, C.lamp, 8));
    at(box(1.8, 0.3, 0.7, NOOK.bench.x - 0.4, 0, NOOK.bench.z - 0.9, C.coral)); at(box(1.9, 0.08, 0.8, NOOK.bench.x - 0.4, 0.3, NOOK.bench.z - 0.9, C.cream));
    at(ball(0.55, 0, 1.8, 0, col, 10)); at(box(0.4, 0.5, 0.3, -0.9, 0.5, -0.4, col)); at(box(0.4, 0.5, 0.3, 0.9, 0.5, -0.4, CART[s.id.length % CART.length]));
    at(box(0.14, 1.6, 0.14, -2.6, 0, 2.0, C.wood)); at(ball(0.26, -2.6, 1.8, 2.0, C.lamp, 8));
  }
  return { inner: merge(I), shell: merge(S) };
}
/** the oshi skins: the stand-in sphere of every site that has no model yet + the extra skin spheres of the models */
function shellsOf(sites: readonly Site[], extra: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const P: THREE.BufferGeometry[] = [...extra];
  for (const s of sites) { const col = new THREE.Color(NEPTUNE_GENRES.find((g) => g.id === s.genre)!.hex).lerp(new THREE.Color('#ffffff'), 0.55); P.push(paint(new THREE.SphereGeometry(2.2, 16, 12).toNonIndexed().translate(s.cx, groundHeight(s.cx, s.cz) + 2.3, s.cz), col)); }
  if (!P.length) { const z = new THREE.BufferGeometry(); z.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); z.setAttribute('color', new THREE.BufferAttribute(new Float32Array(9), 3)); return z; }
  return mergeGeometries(P.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
}
function skyDome(): THREE.Mesh {
  const g = new THREE.SphereGeometry(900, 24, 14); const pos = g.attributes.position, n = pos.count, a = new Float32Array(n * 3);
  const top = new THREE.Color('#d9f5ef'), mid = new THREE.Color('#a9dcec'), low = new THREE.Color('#a3aee0'); const c = new THREE.Color();
  for (let i = 0; i < n; i++) { const y = pos.getY(i) / 900; if (y > 0) c.copy(mid).lerp(top, Math.min(1, y / 0.8)); else c.copy(mid).lerp(low, Math.min(1, -y / 0.5)); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.name = 'sky'; m.renderOrder = -10; return m;
}
function groundMesh(step: number, half: number): THREE.Mesh {
  const n = Math.round((half * 2) / step); const g = new THREE.PlaneGeometry(half * 2, half * 2, n, n); g.rotateX(-Math.PI / 2); const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = groundHeight(x, z); pos.setY(i, y); const s = siteAt(x, z); let dip = 0; if (s) dip = -dipOf(s, Math.hypot(x - s.cx, z - s.cz)) / s.depth;
    c.copy(C.sand).lerp(C.shade, Math.max(0, Math.min(1, (0.2 - y) * 0.7)) * 0.4).lerp(C.mint, 0.12 + 0.1 * Math.sin(x * 0.05 + z * 0.04)).lerp(PINK, Math.max(0, Math.sin(x * 0.09 + 1.3) * Math.cos(z * 0.07)) * 0.28); if (s && s.kind === 'my') c.lerp(C.cream, dip * 0.4);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  // uv: one painted tile per 30 world units; colour (near white) only tints the hollows and the far field; unlit like the buildings (the tile already carries the painted light)
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 30, pos.getZ(i) / 30);
  for (let i = 0; i < pos.count; i++) { const k = 0.93 + 0.07 * col[i * 3]; col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const mat = bend(new THREE.MeshBasicMaterial({ vertexColors: true, map: tileTex('/neptune/ground.webp') }), 'sea-ground-tex'); const m = new THREE.Mesh(g, mat); m.name = 'ground'; return m;
}
/** the painted dressing atlas exists (public/neptune/dress.webp): set by the lab / page before the world is built; `?cards=0` forces the procedural stand-ins */
export const cardsOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('cards') !== '0';
const texCache = new Map<string, THREE.Texture>();
/** a repeating painted tile (public/neptune/*.webp); a flat sand colour shows until it has loaded */
function tileTex(url: string, mirrored = false): THREE.Texture {
  const hit = texCache.get(url); if (hit) return hit; const t = new THREE.Texture(); t.wrapS = t.wrapT = mirrored ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(url, t);
  const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; }; img.src = url; return t;
}
/** the pale sand path tile made in code: light sand with faint ripples, edged by a row of small pebbles and shells in pearl / pink / lilac / seafoam; the outer 4 % is transparent so the edge is soft. u across, v along (tiles) */
function pathTexture(): THREE.CanvasTexture {
  const w = 256, h = 256, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  x.clearRect(0, 0, w, h); const gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#f3e9d6'); gr.addColorStop(0.5, '#faf3e6'); gr.addColorStop(1, '#f3e9d6'); x.fillStyle = gr; x.fillRect(w * 0.04, 0, w * 0.92, h);
  x.strokeStyle = 'rgba(214,196,168,0.35)'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { const y = rnd() * h, x0 = w * (0.2 + rnd() * 0.3); x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + 30, y - 5, x0 + 60 + rnd() * 30, y + 1); x.stroke(); }
  for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(210,190,160,0.35)'; x.beginPath(); x.arc(w * (0.2 + rnd() * 0.6), rnd() * h, 1 + rnd() * 1.5, 0, 6.3); x.fill(); }
  const cols = ['#fdf6ee', '#f7c6d4', '#d6c7f0', '#bfe8d8', '#f9dcc0'];
  for (const side of [0, 1]) for (let i = 0; i < 14; i++) { const cy = (i + 0.5 + (rnd() - 0.5) * 0.3) * (h / 14), cx = side ? w * (0.925 + (rnd() - 0.5) * 0.04) : w * (0.075 + (rnd() - 0.5) * 0.04), rr = 8 + rnd() * 6; x.fillStyle = 'rgba(190,170,150,0.4)'; x.beginPath(); x.ellipse(cx + 1.5, cy + 2.5, rr, rr * 0.8, 0, 0, 6.3); x.fill(); x.fillStyle = cols[Math.floor(rnd() * cols.length)]; x.beginPath(); x.ellipse(cx, cy, rr, rr * 0.82, 0, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,0.6)'; x.beginPath(); x.ellipse(cx - rr * 0.3, cy - rr * 0.3, rr * 0.35, rr * 0.22, 0, 0, 6.3); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(1, 1); return t;
}
/** the SAND PATHS: eight ribbons from My Bubble's hollow to each oshi bubble, textured with the painted stepping-stone tile and faded at both edges by an alpha map; ONE draw; the ribbon follows the sea floor */
function pathsMesh(): THREE.Mesh {
  const P: number[] = [], U: number[] = [], I: number[] = [], Cc: number[] = []; const W = 8; let base = 0; const fade = (i: number, n: number): number => Math.max(0, Math.min(1, Math.min(i, n - i) / 2.5)); // both ends of a ribbon fade out (no hard wedge edge)
  for (const s of OSHI_SITES) {
    const len = Math.hypot(s.cx, s.cz), dx = s.cx / len, dz = s.cz / len, nx = -dz, nz = dx, r0 = 8, r1 = len - 4.5, n = Math.max(2, Math.round((r1 - r0) / 3));
    for (let i = 0; i <= n; i++) { const d = r0 + ((r1 - r0) * i) / n, cx = dx * d, cz = dz * d; for (const sd of [-1, 1]) { const x = cx + nx * sd * W / 2, z = cz + nz * sd * W / 2; P.push(x, groundHeight(x, z) + 0.06, z); U.push(sd < 0 ? 0 : 1, d / 8); Cc.push(1, 1, 1, fade(i, n)); } if (i > 0) { const a = base + (i - 1) * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    base += (n + 1) * 2;
  }
  { const n = 22; for (let i = 0; i <= n; i++) { const z = 9 + ((74 - 9) * i) / n; for (const sd of [-1, 1]) { const x = sd * W / 2; P.push(x, groundHeight(x, z) + 0.06, z); U.push(sd < 0 ? 0 : 1, z / 8); Cc.push(1, 1, 1, i < 3 ? i / 3 : 1); } if (i > 0) { const a = base + (i - 1) * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } base += (n + 1) * 2; } // the start lane: from the player's start to My Bubble's door
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 4)); g.setIndex(I);
  const map = pathTexture();
  const m = new THREE.Mesh(g, bend(new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'sea-path')); m.name = 'paths'; m.renderOrder = 1; return m;
}
/** the REEF RING: the painted reef band of the sea sheet (public/neptune/reef.webp, plump blue / lilac / pink corals, soft top) as a tall open cylinder round the focus, standing just beyond the oshi ring so the horizon is a reef, not a bare blue wall. Not bent; its foot follows the globe's drop at its radius. */
const REEF = { r: 135, h: 62, foot: 6 } as const;
function reefRing(): THREE.Mesh {
  const t = tileTex('/neptune/reef.webp', true); t.repeat.set((2 * Math.PI * REEF.r) / (REEF.h * 4.05), 1);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(REEF.r, REEF.r, REEF.h, 72, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -8; m.name = 'reef'; m.frustumCulled = false; return m;
}
/** the painted WATER COLUMN round the whole scene (surface light far above, soft reef silhouettes at the bottom): an open cylinder textured with the painted panel, mirrored so it wraps without a seam; it follows the camera */
function waterWall(): THREE.Mesh {
  const t = tileTex('/neptune/water.webp', true); t.repeat.set(2.4, 1);
  const g = new THREE.CylinderGeometry(850, 850, 1500, 48, 1, true); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false })); m.position.y = -80; m.renderOrder = -9; m.name = 'water'; /* y -830 .. 670: the camera looks 15 degrees down, so it sees -34 .. +4 degrees: the panel's middle water fills the screen and its painted reef band (bottom 15 %) lands at the far edge of the sea floor */ return m;
}
/** the floating GAME POSTS as painted billboards: the 8 painted game objects of the sheet (atlas 4 x 2) cut to a soft round window, one instanced draw; which object a game shows follows its genre */
const easeOut = (x: number): number => 1 - (1 - x) * (1 - x);
function postsMesh(capacity: number): THREE.InstancedMesh {
  const g = new THREE.PlaneGeometry(1, 1); const cell = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity)), 1); g.setAttribute('cell', cell);
  const tex = tileTex('/neptune/posts.webp'); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: tex }, uBend: BEND.uBend, uFocus: BEND.uFocus, uSize: { value: 2.8 } },
    vertexShader: `attribute float cell; uniform float uBend; uniform vec2 uFocus; uniform float uSize; varying vec2 vUv; varying float vCell;
      void main(){ vUv = uv; vCell = cell; vec4 wp = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); float sc = length(instanceMatrix[0].xyz); vec2 d = wp.xz - uFocus; wp.y -= uBend * dot(d, d); vec4 mv = viewMatrix * wp; mv.xy += position.xy * uSize * sc; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vCell;
      void main(){ float cx = mod(vCell, 4.); float cy = floor(vCell / 4.); vec2 q = vUv; float r = length(q - .5); float a = smoothstep(.56, .46, r); vec2 c = vec2((cx + .06 + q.x * .88) / 4., 1. - (cy + .06 + (1. - q.y) * .88) / 2.); vec4 t = texture2D(map, c); gl_FragColor = vec4(mix(t.rgb, vec3(1.), .4), t.a * a * .9); if (gl_FragColor.a < .02) discard; }` });
  const im = new THREE.InstancedMesh(g, mat, Math.max(1, capacity)); im.count = 0; im.frustumCulled = false; im.name = 'gamePosts'; im.renderOrder = 3; return im;
}
/**
 * The painted DRESSING: hundreds of crossed alpha cards (two vertical quads at 90 degrees) cut from the painted objects of the sheet neptD2 (atlas public/neptune/dress.webp, 5 x 2 cells), ONE instanced draw. Unlit, bent with the globe, fogged with the water; alpha-tested.
 * Placed densely along the sand paths (both sides), round the tower and every oshi building, and as BIG soft cards framing the lower corners of the start view.
 */
/** the start lane (x within 6 of the centre line, from the door's ring to far behind the camera) stays free of dressing and props */
const laneBlocked = (x: number, z: number): boolean => Math.abs(x) < 4.4 && z > 7 && z < 70;
function dressingMesh(count: number, seed: number): THREE.InstancedMesh | null {
  if (count <= 0) return null;
  const quad = (yaw: number): THREE.BufferGeometry => { const g = new THREE.PlaneGeometry(1, 1).toNonIndexed(); g.translate(0, 0.5, 0); g.rotateY(yaw); return g; };
  const geo = mergeGeometries([quad(0), quad(Math.PI / 2)], false)!; const cell = new THREE.InstancedBufferAttribute(new Float32Array(count), 1); geo.setAttribute('cell', cell);
  const tex = tileTex('/neptune/dress.webp'); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.premultiplyAlpha = false; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: tex }, uBend: BEND.uBend, uFocus: BEND.uFocus, uFogC: { value: new THREE.Color('#a8d9e8') }, uFogN: { value: 60 }, uFogF: { value: 320 } },
    vertexShader: `attribute float cell; uniform float uBend; uniform vec2 uFocus; varying vec2 vUv; varying float vCell; varying float vDepth;
      void main(){ vUv = uv; vCell = cell; vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.); vec2 d = wp.xz - uFocus; wp.y -= uBend * dot(d, d); vec4 mv = viewMatrix * wp; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uFogC; uniform float uFogN; uniform float uFogF; varying vec2 vUv; varying float vCell; varying float vDepth;
      void main(){ float cx = mod(vCell, 5.); float cy = floor(vCell / 5.); vec2 c = vec2((cx + vUv.x) / 5., 1. - (cy + (1. - vUv.y)) / 2.); vec4 t = texture2D(map, c); if (t.a < .12) discard; float f = smoothstep(uFogN, uFogF, vDepth); vec3 col = t.rgb; float lum = dot(col, vec3(.3,.59,.11)); col = mix(vec3(lum), col, .82); col.b += max(col.g - col.r, 0.) * .3 + max(col.r - col.g, 0.) * .3; col.g += max(col.r - col.g, 0.) * .12; col = col * .7 + .3; gl_FragColor = vec4(mix(col, uFogC, f * .8), smoothstep(.12, .6, t.a)); }` });
  const im = new THREE.InstancedMesh(geo, mat, count); im.frustumCulled = false; im.name = 'dressing'; const r = mul(seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0;
  const put = (x: number, z: number, h: number, ci: number) => { if (k >= count || laneBlocked(x, z)) return; e.set(0, r() * 6.28, 0); q.setFromEuler(e); const wdt = h * (0.85 + r() * 0.3); m.compose(new THREE.Vector3(x, groundHeight(x, z) - 0.05, z), q, new THREE.Vector3(wdt, h, wdt)); im.setMatrixAt(k, m); cell.setX(k, ci); k++; };
  const okPlace = (x: number, z: number, clear: number) => !ALL_SITES.some((s) => Math.hypot(x - s.cx, z - s.cz) < (s.kind === 'my' ? 7.5 : 8.5)) && pathDist(x, z).lateral >= clear && !(Math.abs(x) < clear && z > 8 && z < 46);
  const big = Math.round(count * 0.08), pathN = Math.round(count * 0.18), towerN = Math.round(count * 0.08), oshiN = Math.round(count * 0.28), layerN = Math.round(count * 0.22);
  // big soft cards framing the lower corners of the start view (near the camera, left and right of the start lane)
  for (let i = 0; i < big; i++) { const sd = i % 2 ? 1 : -1, x = sd * (6.6 + r() * 6), z = 38 + r() * 24; put(x, z, 2.6 + r() * 1.8, Math.floor(r() * 10)); }
  // both sides of the start lane in LAYERS up to the lower corners of the view: small and far near the tower, big and soft at the camera (pink / lilac coral, kelp, anemones, shells)
  for (let i = 0; i < layerN; i++) { const sd = i % 2 ? 1 : -1, z = 12 + r() * 58, near = (z - 12) / 58, x = sd * (4.8 + r() * (7 + near * 20)), h = 1.3 + near * near * 5 + r() * 1.4; if (ALL_SITES.some((s2) => s2.kind === 'oshi' && Math.hypot(x - s2.cx, z - s2.cz) < 10)) continue; put(x, z, h, Math.floor(r() * 10)); }
  // a wider planting ring round each oshi site (10 to 22 u out, everywhere), so the dock views have reef in the middle distance too
  for (let i = 0, g = 0; i < Math.round(count * 0.16) && g < 800; g++) { const st = OSHI_SITES[i % 8], a = r() * 6.28, d = 10 + r() * 12, x = st.cx + Math.sin(a) * d, z = st.cz + Math.cos(a) * d; if (pathDist(x, z).lateral < 3 || ALL_SITES.some((s2) => Math.hypot(x - s2.cx, z - s2.cz) < (s2.kind === 'my' ? 8 : 5.5))) continue; put(x, z, 1.4 + r() * 2.4, Math.floor(r() * 10)); i++; }
  // low shells, stones and flowers along the pebble edging and in the middle distance (lower third)
  for (let i = 0; i < Math.round(count * 0.2); i++) { const sd = i % 2 ? 1 : -1, z = 16 + r() * 46, x = sd * (4.7 + r() * 3.5); if (ALL_SITES.some((s2) => s2.kind === 'oshi' && Math.hypot(x - s2.cx, z - s2.cz) < 10)) continue; put(x, z, 1.2 + r() * 1.3, [6, 6, 7, 8, 8, 9][Math.floor(r() * 6)]); }
  // the big soft foreground corals in the lower corners
  for (let i = 0; i < 12; i++) { const sd = i % 2 ? 1 : -1; put(sd * (5 + r() * 5), 58 + r() * 9, 4.6 + r() * 2.6, [2, 3, 4, 5, 6, 0][Math.floor(r() * 6)]); }
  // along the sand paths, both sides (and the start lane)
  for (let i = 0, g = 0; i < pathN && g < pathN * 20; g++) { const st = OSHI_SITES[Math.floor(r() * 8)], len = Math.hypot(st.cx, st.cz), dx = st.cx / len, dz = st.cz / len, d = 10 + r() * (len - 17), off = (r() < 0.5 ? -1 : 1) * (3.6 + r() * 3.5), x = dx * d - dz * off, z = dz * d + dx * off; if (!okPlace(x, z, 3.2)) continue; put(x, z, 1.3 + r() * 1.6, Math.floor(r() * 10)); i++; }
  for (let i = 0, g = 0; i < pathN * 0.3 && g < 600; g++) { const z = 10 + r() * 34, x = (r() < 0.5 ? -1 : 1) * (3.6 + r() * 4); if (!okPlace(x, z, 3.2)) continue; put(x, z, 1.3 + r() * 1.6, Math.floor(r() * 10)); i++; }
  // round the tower (inside its hollow, outside the footprint) and round each oshi building
  for (let i = 0, g = 0; i < towerN && g < 400; g++) { const a = r() * 6.28, d = 7 + r() * 7, x = Math.sin(a) * d, z = Math.cos(a) * d; if (pathDist(x, z).lateral < 3 || Math.abs(x) < 3.2 && z > 0) continue; put(x, z, 1.4 + r() * 2.2, Math.floor(r() * 10)); i++; }
  for (let i = 0, g = 0; i < oshiN && g < 600; g++) { const st = OSHI_SITES[i % 8], a = r() * 6.28, d = 4.6 + r() * 5.4, len = Math.hypot(st.cx, st.cz), ox = st.cx / len, oz = st.cz / len, back = r() < 0.65, x = back ? st.cx + ox * (3 + r() * 19) - oz * (r() - 0.5) * 24 : st.cx + Math.sin(a) * d, z = back ? st.cz + oz * (3 + r() * 19) + ox * (r() - 0.5) * 24 : st.cz + Math.cos(a) * d; if (pathDist(x, z).lateral < 3) continue; put(x, z, 1.5 + r() * 2.6, Math.floor(r() * 10)); i++; }
  for (let g = 0; k < count && g < count * 6; g++) { const ang = r() * 6.28, rad = 16 + r() * 60, x = Math.cos(ang) * rad, z = Math.sin(ang) * rad; if (okPlace(x, z, 3.2)) put(x, z, 1.4 + r() * 2.2, Math.floor(r() * 10)); }
  im.count = k; im.instanceMatrix.needsUpdate = true; cell.needsUpdate = true; return im;
}
/** is (x, z) on one of the eight sand paths (|lateral| < w)? so the dressing keeps them clear and gathers along them */
function pathDist(x: number, z: number): { lateral: number; t: number } { let best = { lateral: 1e9, t: 0 }; for (const s of OSHI_SITES) { const len = Math.hypot(s.cx, s.cz), dx = s.cx / len, dz = s.cz / len, along = x * dx + z * dz, lat = Math.abs(-x * dz + z * dx); if (along > 8 && along < len - 6 && lat < best.lateral) best = { lateral: lat, t: along / len }; } return best; }
/** kelp clumps, coral clumps and sea flowers as three instanced meshes, in CLUSTERS (a few stalks / heads together, like the paintings), kept out of every hollow and the start lane; coral and flowers take a per-instance pastel colour */
const CORALS = ['#f2a08f', '#f4b3c6', '#c9b6ea', '#f6c9a8', '#9fdcc0'].map((c) => new THREE.Color(c)), FLOWERS = ['#f7b6cc', '#fdf3e8', '#c4b3ea', '#f9d6a0'].map((c) => new THREE.Color(c));
function scatter(count: number, kind: 'kelp' | 'coral' | 'flower', seed: number): THREE.InstancedMesh | null {
  if (count <= 0) return null;
  const W = new THREE.Color('#ffffff');
  const blade = (h: number, w0: number, x: number, z: number, yaw: number, c1: string, c2: string): THREE.BufferGeometry => { const g = new THREE.PlaneGeometry(w0, h, 1, 7).toNonIndexed(); const p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(c1), b = new THREE.Color(c2), t = new THREE.Color(); for (let i = 0; i < p.count; i++) { const f = (p.getY(i) + h / 2) / h; const k = 1 - 0.75 * f * f; p.setX(i, p.getX(i) * k + Math.sin(f * 2.6) * 0.45 * f); p.setY(i, p.getY(i) + h / 2); t.copy(a).lerp(b, f); col[i * 3] = t.r; col[i * 3 + 1] = t.g; col[i * 3 + 2] = t.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.rotateY(yaw); g.translate(x, 0, z); return g; };
  const geo = kind === 'kelp' ? merge([blade(4.6, 0.7, 0, 0, 0, '#5fae8e', '#b5e2c4'), blade(3.8, 0.6, 0.3, 0.2, 1.2, '#6bb895', '#c1e8cc'), blade(3.0, 0.55, -0.3, 0.1, 2.4, '#5fae8e', '#aee0c0'), blade(4.2, 0.65, 0.1, -0.3, 3.6, '#6bb895', '#bfe8cb')])
    : kind === 'coral' ? merge([paint(new THREE.SphereGeometry(1.2, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(), W), paint(new THREE.SphereGeometry(0.7, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed().translate(1.0, 0, 0.3), W), paint(new THREE.ConeGeometry(0.3, 1.8, 6).toNonIndexed().translate(-0.9, 0.9, 0.2), W)])
    : merge([paint(new THREE.CylinderGeometry(0.05, 0.08, 1.4, 5).toNonIndexed().translate(0, 0.7, 0), C.kelp), paint(new THREE.SphereGeometry(0.55, 8, 6).toNonIndexed().scale(1, 0.4, 1).translate(0, 1.45, 0), W), paint(new THREE.SphereGeometry(0.2, 6, 5).toNonIndexed().translate(0, 1.6, 0), C.lamp)]);
  const im = new THREE.InstancedMesh(geo, kind === 'kelp' ? lambert('sea-kelp2', { side: THREE.DoubleSide }) : lambert('sea-' + kind), count); const r = mul(seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0, guard = 0;
  const per = kind === 'kelp' ? 4 : kind === 'coral' ? 3 : 5; const centres: { x: number; z: number }[] = [];
  while (centres.length < Math.ceil(count / per) && guard++ < count * 80) {
    let x: number, z: number;
    if (r() < 0.6) { const st = OSHI_SITES[Math.floor(r() * 8)], len = Math.hypot(st.cx, st.cz), dx = st.cx / len, dz = st.cz / len, d = 14 + r() * (len - 24), off = (r() < 0.5 ? -1 : 1) * (5 + r() * 7); x = dx * d - dz * off; z = dz * d + dx * off; } // along the paths
    else { const ang = r() * Math.PI * 2, rad = 10 + r() * 120; x = Math.cos(ang) * rad; z = Math.sin(ang) * rad; }
    if (ALL_SITES.some((s) => Math.hypot(x - s.cx, z - s.cz) < (s.kind === 'my' ? 9 : 9))) continue; if (Math.abs(x) < 6 && z > 8) continue; if (pathDist(x, z).lateral < 4.2) continue; centres.push({ x, z });
  }
  guard = 0;
  while (k < count && guard++ < count * 40 && centres.length) {
    const c0 = centres[Math.floor(r() * centres.length)], x = c0.x + (r() - 0.5) * 5, z = c0.z + (r() - 0.5) * 5; if (ALL_SITES.some((s) => Math.hypot(x - s.cx, z - s.cz) < (s.kind === 'my' ? 8 : 8.5))) continue; if (pathDist(x, z).lateral < 3.6) continue;
    const sc = (kind === 'flower' ? 0.9 : 0.7) + r() * 0.9; e.set(kind === 'kelp' ? (r() - 0.5) * 0.3 : 0, r() * 6.28, kind === 'kelp' ? (r() - 0.5) * 0.3 : 0); q.setFromEuler(e); m.compose(new THREE.Vector3(x, groundHeight(x, z) - 0.1, z), q, new THREE.Vector3(sc, sc, sc)); im.setMatrixAt(k, m);
    if (kind !== 'kelp') im.setColorAt(k, (kind === 'coral' ? CORALS : FLOWERS)[Math.floor(r() * (kind === 'coral' ? CORALS.length : FLOWERS.length))]); k++;
  }
  im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.name = kind; return im;
}
function dotTexture(ring: boolean): THREE.Texture { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!; if (ring) { g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.arc(16, 16, 12, 0, Math.PI * 2); g.stroke(); } else { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(16, 16, 13, 0, Math.PI * 2); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function createWorld(o: { stage: number; tier?: QualityTier }): NeptuneWorld {
  const tier = o.tier ?? neptuneTier(); const S = neptuneSettings(tier); const scene = new THREE.Scene(); scene.background = new THREE.Color('#a9dcec');
  const fog = new THREE.Fog('#a8d9e8', 55, 300); scene.fog = fog;
  scene.add(new THREE.HemisphereLight('#f2fcff', '#f0dfc8', 1.15)); scene.add(new THREE.AmbientLight('#f3fbf8', 0.55)); const sun = new THREE.DirectionalLight('#fffbe8', 1.3); sun.position.set(-30, 80, 40); scene.add(sun);
  const sky = skyDome(); scene.add(sky); const wall = waterWall(); scene.add(wall); const reef = reefRing(); scene.add(reef); const paths = pathsMesh(); scene.add(paths); const ground = groundMesh(S.groundStep, 170); scene.add(ground);
  /** a small painted round door with three steps in front of each oshi building, on the side that faces My Bubble: the way in must always be readable, also on a giant clam or an anemone */
  { const wood = new THREE.Color('#b98257'), cream = new THREE.Color('#f6ead2'), gold = new THREE.Color('#e9c46a'), parts: THREE.BufferGeometry[] = [];
    for (const st of OSHI_SITES) {
      const len = Math.hypot(st.cx, st.cz), yaw = Math.atan2(-st.cx, -st.cz), dx = -st.cx / len, dz = -st.cz / len, px = st.cx + dx * 4.3, pz = st.cz + dz * 4.3, y0 = groundHeight(px, pz);
      const loc = [box(2.3, 0.3, 1.7, 0, 0, 0.55, cream), box(1.9, 0.3, 1.2, 0, 0.3, 0.3, cream), box(1.6, 0.3, 0.7, 0, 0.6, 0.1, cream), box(1.5, 1.55, 0.28, 0, 0.9, -0.15, wood), cyl(0.75, 0.28, 0, 2.45, -0.15, wood, Math.PI / 2, 16), box(0.16, 0.16, 0.12, 0.42, 1.6, 0.0, gold)];
      const g = merge(loc); g.rotateY(yaw); g.translate(px, y0, pz); parts.push(g);
    }
    const dm = new THREE.Mesh(merge(parts), lambert('sea-oshi-door')); dm.name = 'oshiDoors'; scene.add(dm); }
  const oshi = buildOshi(); const oi = new THREE.Mesh(oshi.inner, lambert('sea-oshi')); oi.name = 'oshiBubbles'; scene.add(oi); const os = new THREE.Mesh(oshi.shell, shellMat('sea-oshi-shell')); os.name = 'oshiShells'; os.renderOrder = 2; scene.add(os);
  const dress = dressingMesh(S.cards, 23); if (dress) scene.add(dress);
  // the two painted props of the Tripo models: coral MOUNDS (neptT5) and sand LAMPS (neptT6), each ONE instanced draw (simplified to ~800 triangles), standing along the paths
  if (glbOn() && typeof window !== 'undefined' && S.cards > 0) {
    const props: [GlbKind, number, number][] = [['coral', Math.round(Math.min(S.cards, 420) / 140), 31], ['lamp', Math.round(Math.min(S.cards, 420) / 140), 37]];
    for (const [kind, n, sd] of props) void loadNeptuneGlb(kind).then((g) => {
      if (!g || n <= 0) return; const im = new THREE.InstancedMesh((kind === 'lamp' ? simplifiedGeometry(g.geometry, 1800) : g.geometry), bend(glbMaterial(g.map), `sea-prop-${kind}`), n); im.name = `prop-${kind}`; im.frustumCulled = false; const r = mul(sd), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0;
      const put = (x: number, z: number, sc: number) => { if (k >= n) return; e.set(0, r() * 6.28, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(x, groundHeight(x, z) - 0.05, z), q, new THREE.Vector3(sc, sc, sc)); im.setMatrixAt(k++, m); };
      for (let i = 0, t = 0; i < n && t < n * 40; t++) {
        let x: number, z: number;
        if (kind === 'lamp' && i < n * 0.5) { z = 14 + ((i % 8) + 1) * 5.6 - 2; x = (i % 2 ? 1 : -1) * 4.9; } // a row of lamps down the start lane, both sides
        else if (r() < (kind === 'lamp' ? 0.6 : 0.7)) { const st = OSHI_SITES[i % 8], a = r() * 6.28, d = kind === 'lamp' ? 5.4 + r() * 1.5 : 6.5 + r() * 8; x = st.cx + Math.sin(a) * d; z = st.cz + Math.cos(a) * d; } // round each oshi building, also behind and beside it (the dock view)
        else { const st = OSHI_SITES[Math.floor(r() * 8)], len = Math.hypot(st.cx, st.cz), dx = st.cx / len, dz = st.cz / len, d = 11 + r() * (len - 19), off = (r() < 0.5 ? -1 : 1) * (kind === 'lamp' ? 4.9 : 4.6 + r() * 4); x = dx * d - dz * off; z = dz * d + dx * off; }
        if (laneBlocked(x, z) && !(kind === 'lamp' && Math.abs(x) > 4.4 && Math.abs(x) < 5.4) || ALL_SITES.some((s2) => Math.hypot(x - s2.cx, z - s2.cz) < (s2.kind === 'my' ? 8 : 8.5))) continue;
        put(x, z, kind === 'lamp' ? 1 : 0.9 + r() * 0.7); i++;
      }
      im.count = k; im.instanceMatrix.needsUpdate = true; scene.add(im);
    });
  }
  // the procedural kelp / coral / flowers stay only while the painted dressing atlas is missing (a tiny probe decides, see `cardsOn`)
  const kelp = cardsOn() ? null : scatter(S.kelp, 'kelp', 7); if (kelp) scene.add(kelp); const coral = cardsOn() ? null : scatter(S.coral, 'coral', 11); if (coral) scene.add(coral); const flowers = cardsOn() ? null : scatter(Math.round(S.coral * 1.3), 'flower', 19); if (flowers) scene.add(flowers);

  const my = buildBubble(o.stage); const bi = new THREE.Mesh(my.inner, lambert('sea-my')); bi.name = 'myBubble'; const bs = new THREE.Mesh(my.shell, shellMat('sea-my-shell')); bs.name = 'myBubbleShell'; bs.renderOrder = 2;
  const y0 = groundHeight(MY_SITE.cx, MY_SITE.cz); bi.position.set(MY_SITE.cx, y0, MY_SITE.cz); bs.position.copy(bi.position); scene.add(bi); scene.add(bs);
  // ---- the Tripo GLBs (public/neptune/*.glb) when they exist: My Bubble's whole tower from stage GLB_FROM.bubble, each oshi building in its place (the genre -> building table OSHI_BUILDING); the procedural stand-ins stay for whatever did not load
  let towerGlb: THREE.Mesh | null = null; const oshiDone = new Set<string>(); const glbInfo = { bubble: false, oshi: 0 }; const disposers: (() => void)[] = []; const glbSkins = new Map<string, THREE.BufferGeometry[]>(); let glbRebuild: ((fx: number, fz: number) => void) | null = null; const G0 = { fx: 0, fz: 40 };
  const syncBubble = () => { const on = !!towerGlb && w.stage >= GLB_FROM.bubble; if (towerGlb) towerGlb.visible = on; bi.visible = !on; bs.visible = !on; };
  if (glbOn() && typeof window !== 'undefined') {
    void loadNeptuneGlb('bubble').then((g) => { if (!g) return; towerGlb = new THREE.Mesh(g.geometry, bend(glbMaterial(g.map), 'sea-glb')); towerGlb.name = 'myBubbleGlb'; towerGlb.position.copy(bi.position); scene.add(towerGlb); glbInfo.bubble = true; syncBubble(); });
    // the 8 oshi models: one atlas texture + two merged meshes (near = full detail, far = simplified), see glb.ts; skins (translucent pearly spheres) replace the stand-in shell of every building that loaded
    const atlas = createAtlas(); disposers.push(() => atlas.dispose()); const batchMat = bend(new THREE.MeshBasicMaterial({ map: atlas.tex }), 'sea-glb-atlas');
    const nearM = new THREE.Mesh(new THREE.BufferGeometry(), batchMat); nearM.name = 'oshiNear'; nearM.frustumCulled = false; const farM = new THREE.Mesh(new THREE.BufferGeometry(), batchMat); farM.name = 'oshiFar'; farM.frustumCulled = false; scene.add(nearM, farM);
    const placed = new Map<string, { full: THREE.BufferGeometry; low: THREE.BufferGeometry; x: number; z: number }>(); let nearKey = '';
    const rebuild = (fx: number, fz: number) => {
      const near: THREE.BufferGeometry[] = [], far: THREE.BufferGeometry[] = []; let key = '';
      for (const [id, v] of placed) { const isNear = Math.hypot(v.x - fx, v.z - fz) < LOD_NEAR; key += isNear ? '1' : '0'; (isNear ? near : far).push(isNear ? v.full : v.low); }
      key += placed.size; if (key === nearKey) return; nearKey = key;
      nearM.geometry.dispose(); farM.geometry.dispose(); nearM.geometry = near.length ? mergeGeometries(near, false)! : new THREE.BufferGeometry(); farM.geometry = far.length ? mergeGeometries(far, false)! : new THREE.BufferGeometry();
    };
    glbRebuild = rebuild;
    const skinOf = (kind: keyof typeof SKINS | string, s: Site, H: number): THREE.BufferGeometry[] => (SKINS[kind as keyof typeof SKINS] ?? []).map((k) => paint(new THREE.SphereGeometry(k.r * H, 16, 12).toNonIndexed().translate(s.cx + (k.x ?? 0) * H, groundHeight(s.cx, s.cz) + k.y * H, s.cz + (k.z ?? 0) * H), new THREE.Color('#d8f0ee')));
    let idx = 0;
    for (const s of OSHI_SITES) {
      const b = OSHI_BUILDING[s.genre!]; const cell = idx++; void loadNeptuneGlb(b.kind).then((g) => {
        if (!g) return; const img = (g.map as THREE.Texture & { image?: unknown }).image; if (img) atlas.put(cell, img);
        const y0 = groundHeight(s.cx, s.cz), yaw = Math.atan2(-s.cx, -s.cz); const full = placeInAtlas(g.geometry, cell, s.cx, y0, s.cz, yaw); const low = placeInAtlas(simplifiedGeometry(g.geometry, b.kind === 'oshi-a' ? 2400 : LOD_TRIS), cell, s.cx, y0, s.cz, yaw);
        placed.set(s.id, { full, low, x: s.cx, z: s.cz }); nearKey = ''; oshiDone.add(s.id); glbInfo.oshi = oshiDone.size; glbSkins.set(s.id, skinOf(b.kind, s, g.size.y));
        const rest = buildOshi(OSHI_SITES.filter((x) => !oshiDone.has(x.id))); oi.geometry.dispose(); oi.geometry = rest.inner;
        os.geometry.dispose(); os.geometry = shellsOf(OSHI_SITES.filter((x) => !oshiDone.has(x.id)), [...glbSkins.values()].flat());
        rebuild(G0.fx, G0.fz);
      });
    }
  }
  const CAP = S.capsules + 8; const posts = postsMesh(CAP); scene.add(posts); const cellOf = (g: { id: string }) => coverCell(g);
  // the GAME SHELLS: each floating game is one CLOSED lavender clam (the Tripo console with its lid shut, closedShell.ts), ONE instanced draw, tinted by the game's genre (the maker's own games warm pearl), with the painted charm (the cover hint) as a small billboard above it
  const SHELL_W = 3.4, SHELL_TILT = 0.85; const fpos: { x: number; y: number; z: number; s: number }[] = []; let shells: THREE.InstancedMesh | null = null; const genreTint = new Map(NEPTUNE_GENRES.map((g) => [g.id, new THREE.Color(shellPaletteOf(g.id))])); const mineTint = new THREE.Color('#fff1d2'); let shellSize = new THREE.Vector3(1, 0.49, 0.83); const appear = new Map<string, number>(); let lastHide: string | null = null, lastT = 0;
  if (glbOn() && typeof window !== 'undefined' && S.capsules > 0) void loadClosedShell(2200).then((cs) => { if (!cs) return; shellSize = cs.size; const mat = bend(new THREE.MeshBasicMaterial({ map: cs.map, side: THREE.DoubleSide }), 'sea-shell'); shells = new THREE.InstancedMesh(cs.geometry, mat, Math.max(1, CAP)); shells.count = 0; shells.frustumCulled = false; shells.name = 'gameShells'; shells.setColorAt(0, new THREE.Color('#ffffff')); scene.add(shells); (posts.material as THREE.ShaderMaterial).uniforms.uSize.value = 1.05; });
  const sq = new THREE.Quaternion(), se = new THREE.Euler(0, 0, 0, 'YXZ'), camP = new THREE.Vector3(0, 0, 60), sv = new THREE.Vector3(), ss = new THREE.Vector3();
  const fm = new THREE.Matrix4(), fq = new THREE.Quaternion(), fe = new THREE.Euler(), fc = new THREE.Color();
  const mk = (n: number, ring: boolean, size: number, opacity: number, name: string) => { const g = new THREE.BufferGeometry(); const arr = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); const tex = dotTexture(ring); const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size, sizeAttenuation: true, map: tex, transparent: true, opacity, alphaTest: 0.3, depthWrite: false, fog: true })); p.frustumCulled = false; p.name = name; scene.add(p); return { arr, g, tex }; };
  const bub = mk(S.bubbles, true, SEA.size * 4, 0.85, 'bubbles'), sb = mk(Math.max(1, CAP * 4), true, SEA.size * 5.5, 0.95, 'shellBubbles'), snow = mk(S.snow, false, SEA.size * 1.6, 0.7, 'seaSnow');
  const w: NeptuneWorld = {
    scene, fog, stage: o.stage, tier,
    setFloating(items, o) {
      const hide = o?.hide ?? null, t = o?.t ?? 0, dt = Math.max(0, Math.min(0.1, t - lastT)); lastT = t; if (lastHide && !hide) appear.set(lastHide, 0); lastHide = hide; for (const [id, v] of appear) { const nv = v + dt / 0.5; if (nv >= 1) appear.delete(id); else appear.set(id, nv); }
      const n = Math.min(items.length, CAP); posts.count = n; fpos.length = n; const cell = posts.geometry.getAttribute('cell') as THREE.InstancedBufferAttribute;
      if (shells) shells.count = n;
      for (let i = 0; i < n; i++) {
        const f = items[i], mine = !!f.game.mine, k = mine ? 1.25 : 1, vis = f.game.id === hide ? 0 : appear.has(f.game.id) ? easeOut(appear.get(f.game.id)!) : 1, gy = f.y + groundHeight(f.x, f.z);
        fpos[i] = { x: f.x, y: gy, z: f.z, s: SHELL_W * k * vis };
        if (shells) { se.set(SHELL_TILT + Math.sin(t * 0.6 + i) * 0.06, Math.atan2(camP.x - f.x, camP.z - f.z) + Math.sin(t * 0.35 + i * 1.7) * 0.35, Math.sin(t * 0.8 + i * 2.1) * 0.05); /* the best side (top three-quarter) always turned to the viewer */ sq.setFromEuler(se); const sc = SHELL_W * k * vis; sv.set(f.x, gy - shellSize.y * 0.35 * SHELL_W * k, f.z); ss.set(sc, sc, sc); fm.compose(sv, sq, ss); shells.setMatrixAt(i, fm); shells.setColorAt(i, (mine ? mineTint : genreTint.get(f.game.genre) ?? mineTint)); }
        fm.compose(new THREE.Vector3(f.x, gy + (shells ? 1.35 * k * vis : 0), f.z), fq.identity(), new THREE.Vector3(k * vis, k * vis, k * vis)); posts.setMatrixAt(i, fm); cell.setX(i, cellOf(f.game));
      }
      posts.instanceMatrix.needsUpdate = true; cell.needsUpdate = true; if (shells) { shells.instanceMatrix.needsUpdate = true; if (shells.instanceColor) shells.instanceColor.needsUpdate = true; }
    },
    setStage(n) { w.stage = Math.max(0, Math.min(8, Math.round(n))); const b = buildBubble(w.stage); bi.geometry.dispose(); bi.geometry = b.inner; bs.geometry.dispose(); bs.geometry = b.shell; syncBubble(); },
    glb: () => ({ ...glbInfo }),
    update(t, camera, reduced, focus) {
      camP.copy(camera.position);
      sky.position.copy(camera.position); wall.position.x = camera.position.x; wall.position.z = camera.position.z; const cx = camera.position.x, cz = camera.position.z, p: [number, number, number] = [0, 0, 0]; const k = BEND.uBend.value, fx = BEND.uFocus.value.x, fz = BEND.uFocus.value.y;
      for (let i = 0; i < S.bubbles; i++) { particleAt(i, t, cx, cz, 'bubble', reduced, p); bub.arr[i * 3] = p[0]; bub.arr[i * 3 + 1] = p[1] + bendDrop(k, p[0], p[2], fx, fz) + groundHeight(p[0], p[2]); bub.arr[i * 3 + 2] = p[2]; }
      { const nb = sb.arr.length / 3; for (let m = 0; m < nb; m++) { const i = m >> 2, j = m & 3, f = fpos[i]; if (!f || f.s < 0.05) { sb.arr[m * 3 + 1] = -500; continue; } const ph = reduced ? (j + 1) / 5 : (t * 0.28 + j * 0.25 + i * 0.17) % 1, px = f.x + Math.sin(t * 0.9 + j * 2.1 + i) * 0.22 * f.s * (reduced ? 0 : 1) + (j - 1.5) * 0.18 * f.s, pz = f.z + 0.1 * f.s; sb.arr[m * 3] = px; sb.arr[m * 3 + 1] = f.y - 0.55 * f.s - ph * 2.2 + bendDrop(k, px, pz, fx, fz); sb.arr[m * 3 + 2] = pz; } sb.g.attributes.position.needsUpdate = true; }
      for (let i = 0; i < S.snow; i++) { particleAt(i + 1000, t, cx, cz, 'snow', reduced, p); snow.arr[i * 3] = p[0]; snow.arr[i * 3 + 1] = p[1] + bendDrop(k, p[0], p[2], fx, fz) + groundHeight(p[0], p[2]); snow.arr[i * 3 + 2] = p[2]; }
      reef.position.set(focus.x, -k * REEF.r * REEF.r - REEF.foot + REEF.h / 2, focus.z); G0.fx = focus.x; G0.fz = focus.z; glbRebuild?.(focus.x, focus.z);
      bub.g.attributes.position.needsUpdate = true; snow.g.attributes.position.needsUpdate = true;
      // the bubbles breathe (a slow squash, none when calm)
      const br = reduced ? 1 : 1 + Math.sin(t * 1.1) * 0.012; bs.scale.set(br, 1 / br, br); os.scale.set(1, 1, 1); 
    },
    tris() { let n = 0; scene.traverse((m) => { const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g && (m as THREE.Mesh).isMesh) { const c = (g.index ? g.index.count : g.attributes.position.count) / 3; n += m instanceof THREE.InstancedMesh ? c * m.count : c; } }); return Math.round(n); },
    dispose() { disposers.forEach((d) => d()); bub.tex.dispose(); snow.tex.dispose(); scene.traverse((m) => { const x = m as THREE.Mesh; x.geometry?.dispose?.(); const mt = x.material as THREE.Material | undefined; mt?.dispose?.(); }); },
  };
  void GLOBE; void BUBBLE; void ROOMS;
  return w;
}
