// The race course scene pieces (SATURN-EXPLORE-DESIGN 4.4, look after the concept images EX1 / EX3): a vinyl ribbon with 3 lane bands (cream dashed dividers, groove lines along the travel), a raised cream rim, honey-brass posts with a thin rail and
// pastel pennant strings, a checkered start strip under a TONEARM gate, the round genre LABEL in the infield, sand ground, a few mesas. All procedural (canvas textures + merged vertex-coloured geometry), cost 0. Each course is built once from the
// pure `Course` samples and disposed on leaving. Draw budget (race): road 1, rim 1, brass 1, pennants 1, gate 1 + strip 1, label 1, ground 1, mesas 1, sky 1 = 10 (+ orbs 4, trike, Bluena).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEND, bend } from '@/components/meadow/look';
import { genreOf, type GenreId } from '@/lib/saturnplay/config';
import { COURSE, type Course } from '@/lib/saturnplay/course/generate';
import { nearestS, normalAt, posAt, sampleAt, tangentAt } from '@/lib/saturnplay/course/frame';
import { createSky, updateSky } from './world';
import { ROAD_Y, colorGeo, plain, ribbon, type Prof } from './ribbonGeo';
import { createHall, type Hall } from './hallWorld';
import { boxUV, deckParts } from './deckWorld';
import { loadKit } from './kitLoad';
import { eggHill, puffCluster, seaTexture, treeGeo } from './cloudWorld';
import { TREE_OF, TREE_TINT, roadTintOf, treePlan } from '@/lib/saturnplay/course/style';
import { HALL, type HallStage } from '@/lib/saturnplay/explore/hall';
import { accessGap, inGap, plazaPlan, type PlazaPlan } from '@/lib/saturnplay/course/plazaDrive';
import { LABEL_OF_GENRE, cellRect, type SaturnTextures } from './saturnTextures';

const mk = (w: number, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const tex = (c: HTMLCanvasElement, repeat?: [number, number], aniso = 8) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); } return t; };

/** the road: dusty-plum vinyl (a hint of the genre colour), fine grooves along the travel that break up along it (the speed cue), cream dashed lane dividers, cream edge bands, two smooth track gaps. Width maps across 0..1 = d -3.9 .. +3.9. */
export function roadTexture(tintHex: string, seed = 5, mix = 0.22): THREE.CanvasTexture {
  const W = 512, H = 256, [c, g] = mk(W, H), r = rng(seed); const base = new THREE.Color('#756ba8').lerp(new THREE.Color(tintHex), mix);
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, W, H);
  const px = (d: number) => ((d + 3.9) / 7.8) * W;
  // grooves: hairline columns along the travel, with dropouts so they stream past
  for (let x = 0; x < W; x += 1.4) { const j = r(); g.strokeStyle = j < 0.45 ? `rgba(90,60,90,${mix > 0.5 ? 0.05 : 0.20})` : j < 0.8 ? (mix > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.12)') : `rgba(70,45,70,${mix > 0.5 ? 0.03 : 0.12})`; g.lineWidth = 0.8; let y = r() * 40; while (y < H) { const l = 30 + r() * 90; g.beginPath(); g.moveTo(x, y); g.lineTo(x, Math.min(H, y + l)); g.stroke(); y += l + r() * 40; } }
  // the three lane bands: a slightly lighter wash between the dividers, the 2 gaps smooth
  for (const e of [-2.2, 0, 2.2]) { g.fillStyle = 'rgba(190,175,230,0.12)'; g.fillRect(px(e - 1.0), 0, px(e + 1.0) - px(e - 1.0), H); }
  for (const e of [-1.1, 1.1]) { g.fillStyle = mix > 0.5 ? 'rgba(90,60,90,0.13)' : 'rgba(40,28,80,0.20)'; g.fillRect(px(e - 0.08), 0, px(e + 0.08) - px(e - 0.08), H); }
  // cream dashed dividers + solid edge bands (EX3)
  g.strokeStyle = 'rgba(255,243,214,0.85)'; g.lineWidth = 4; g.setLineDash([H / 4 * 0.55, H / 4 * 0.45]); for (const e of [-1.1, 1.1]) { g.beginPath(); g.moveTo(px(e), 0); g.lineTo(px(e), H); g.stroke(); } g.setLineDash([]);
  g.fillStyle = 'rgba(247,232,196,0.95)'; for (const e of [-3.65, 3.65]) g.fillRect(px(e - 0.22), 0, px(e + 0.22) - px(e - 0.22), H);
  // a sheen across (no glow)
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.07)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return tex(c, undefined, 8);
}
/** the checkered start strip */
function checkerTexture(): THREE.CanvasTexture { const [c, g] = mk(256, 64); const cell = 32; for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#fbf1d6' : '#6c5fa6'; g.fillRect(x * cell, y * cell, cell, cell); } return tex(c, undefined, 4); }
/** the round genre label of the stretched record: genre pastel, a cream ring, the word, a simple icon glyph */
export function labelTexture(genre: GenreId | null): THREE.CanvasTexture {
  const S = 512, [c, g] = mk(S), gi = genre ? genreOf(genre) : null, hex = gi?.hex ?? '#f3e4bd';
  g.fillStyle = '#' + new THREE.Color(hex).lerp(new THREE.Color('#fffaf0'), 0.25).getHexString(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.fill();
  g.strokeStyle = 'rgba(190,150,80,0.7)'; for (const [f, w] of [[0.95, 10], [0.8, 4], [0.34, 5]] as const) { g.lineWidth = w; g.beginPath(); g.arc(S / 2, S / 2, (S / 2) * f, 0, 7); g.stroke(); }
  g.fillStyle = '#6a5384'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 74px "Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif'; if (gi) g.fillText(gi.label, S / 2, S * 0.64, S * 0.7);
  // icon: a round pastel face-like glyph with the genre-specific mark (simple shapes only)
  g.fillStyle = 'rgba(255,250,236,0.95)'; g.beginPath(); g.arc(S / 2, S * 0.36, S * 0.13, 0, 7); g.fill(); g.fillStyle = '#' + new THREE.Color(hex).multiplyScalar(0.8).getHexString();
  const id = genre ?? 'food'; const cx = S / 2, cy = S * 0.36; g.beginPath();
  if (id === 'food') { g.arc(cx, cy + 6, 38, 0, Math.PI); g.fill(); g.fillRect(cx - 42, cy - 8, 84, 8); } else if (id === 'pet') { g.arc(cx, cy + 12, 26, 0, 7); g.fill(); for (const dx of [-34, -12, 12, 34]) { g.beginPath(); g.arc(cx + dx, cy - 22 + Math.abs(dx) * 0.3, 10, 0, 7); g.fill(); } } else if (id === 'fan') { for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 18 : 44; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); g.fill(); } else if (id === 'game') { g.roundRect(cx - 44, cy - 24, 88, 48, 20); g.fill(); g.fillStyle = 'rgba(255,250,236,0.95)'; g.fillRect(cx - 28, cy - 4, 24, 8); g.fillRect(cx - 20, cy - 12, 8, 24); } else if (id === 'murmur') { g.arc(cx, cy, 38, 0.6, Math.PI * 2 - 0.6); g.arc(cx + 14, cy, 30, Math.PI * 2 - 0.9, 0.9, true); g.fill(); } else if (id === 'voiceplay') { for (const [dx, h] of [[-30, 22], [-10, 44], [10, 30], [30, 14]] as const) g.fillRect(cx + dx - 6, cy - h / 2, 12, h); } else { g.arc(cx, cy, 34, 0, 7); g.fill(); }
  return tex(c, undefined, 4);
}
const sandTex = (): THREE.CanvasTexture => { const [c, g] = mk(256); const r = rng(5); g.fillStyle = '#fbeed0'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 700; i++) { const x = r() * 256, y = r() * 256, l = 10 + r() * 30, a = (r() - 0.5) * 0.5; g.strokeStyle = r() < 0.5 ? 'rgba(214,170,110,0.16)' : 'rgba(255,255,255,0.35)'; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } return tex(c, [70, 70], 4); };

export { ribbon, type Prof } from './ribbonGeo';

export type CourseWorld = {
  scene: THREE.Scene; sky: THREE.Mesh; fog: THREE.Fog; course: Course; group: THREE.Group;
  /** the tonearm gate: dip it when the trike passes (t 0..1 = the dip animation) */ gate: THREE.Group;
  /** the plaza: how to get in (lib/saturnplay/course/plazaDrive.ts) and the hall that grows with the works */ plan: PlazaPlan; hall: Hall; setHallStage(s: HallStage): void;
  update(time: number, cam: THREE.PerspectiveCamera, focus: { x: number; z: number }): void; dipGate(): void; dispose(): void;
};

/** the plaza paving (XC2): cream stone with a ring of petals in the course's tint round a round medallion */
export function pavingTexture(tintHex: string): THREE.CanvasTexture {
  const S = 512, [c, g] = mk(S); const cx = S / 2; g.fillStyle = '#f3e6c6'; g.fillRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(cx, cx, cx - 1, 0, 7); g.clip();
  g.strokeStyle = 'rgba(190,160,110,0.35)'; g.lineWidth = 2; for (const f of [0.96, 0.62, 0.3]) { g.beginPath(); g.arc(cx, cx, cx * f, 0, 7); g.stroke(); }
  const t = new THREE.Color(tintHex), petal = '#' + t.clone().lerp(new THREE.Color('#ffffff'), 0.25).getHexString(), petal2 = '#' + t.clone().lerp(new THREE.Color('#ffffff'), 0.55).getHexString();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; g.save(); g.translate(cx + Math.cos(a) * cx * 0.78, cx + Math.sin(a) * cx * 0.78); g.rotate(a); g.fillStyle = k % 2 ? petal : petal2; g.beginPath(); g.ellipse(0, 0, cx * 0.13, cx * 0.075, 0, 0, 7); g.fill(); g.restore(); }
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.save(); g.translate(cx + Math.cos(a) * cx * 0.46, cx + Math.sin(a) * cx * 0.46); g.rotate(a); g.fillStyle = petal2; g.beginPath(); g.ellipse(0, 0, cx * 0.1, cx * 0.055, 0, 0, 7); g.fill(); g.restore(); }
  g.restore(); const pt = tex(c, undefined, 4);
  // the painted plaza disc (saturnXKtexPetal) replaces the drawn one as soon as it has loaded, softly tinted with the genre colour; the drawn one stays if it cannot load
  if (typeof Image !== 'undefined') { const im = new Image(); im.onload = () => { g.clearRect(0, 0, S, S); g.drawImage(im, 0, 0, S, S); g.save(); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.16; g.fillStyle = tintHex; g.fillRect(0, 0, S, S); g.restore(); pt.needsUpdate = true; }; im.src = '/saturn/xk/tex-petal.webp'; }
  return pt;
}
const SEA_Y = -16; // the cloud sea under the viaduct (the deck's piers end here)
export function createCourseWorld(c: Course, genre: GenreId | null, tx: SaturnTextures | null, hallStage: HallStage = 0): CourseWorld {
  const scene = new THREE.Scene(); const fog = new THREE.Fog(0xf3e2ea, 45, 240); scene.fog = fog; scene.background = new THREE.Color(0xf3e2ea);
  scene.add(new THREE.HemisphereLight(0xfff3e6, 0xe9c9a6, 1.9)); const sun = new THREE.DirectionalLight(0xffe7c8, 2.0); sun.position.set(-60, 120, 80); scene.add(sun);
  const sky = createSky(tx ? tx.sky : null, !!tx); scene.add(sky); // the Tier A sky strip through the shared module (saturnTextures.ts)
  const group = new THREE.Group(); group.name = 'course'; scene.add(group); const tint = roadTintOf(genre); const tier = tx?.tier ?? 'mid'; const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => { disposables.push(x); return x; };
  // the ribbon: road top (textured) 7.8 wide; its tile is chosen so the texture repeats a whole number of times round the lap (no seam)
  const reps = Math.max(1, Math.round(c.length / 12)), tile = c.length / reps;
  const road = ribbon(c, [{ d: -3.9, y: 0 }, { d: 3.9, y: 0 }], { uv: true, tile, flip: false });
  const roadTex = own(roadTexture(tint, c.seed % 97, 0.92)); roadTex.wrapT = THREE.RepeatWrapping; roadTex.wrapS = THREE.ClampToEdgeWrapping;
  const roadMesh = new THREE.Mesh(road, own(bend(new THREE.MeshLambertMaterial({ map: roadTex, side: THREE.DoubleSide }), 'road'))); roadMesh.name = 'road'; roadMesh.frustumCulled = false; group.add(roadMesh);
  // the rim (a bevelled cream lip 0.8 u high) and the skirt down to the ground, both sides; one merged vertex-coloured mesh
  const cream = '#f4e6c1', creamTop = '#fbf1d6', honey = '#e2b968', brassHexC = '#d9ad4b';
  const rimL: Prof = [{ d: -3.9, y: 0, hex: cream }, { d: -4.0, y: 0.82, hex: creamTop }, { d: -4.3, y: 0.82, hex: creamTop }, { d: -4.45, y: 0, hex: cream }, { d: -4.45, y: -ROAD_Y, hex: honey }];
  const rimR: Prof = [{ d: 3.9, y: 0, hex: cream }, { d: 4.0, y: 0.82, hex: creamTop }, { d: 4.3, y: 0.82, hex: creamTop }, { d: 4.45, y: 0, hex: cream }, { d: 4.45, y: -ROAD_Y, hex: honey }];
  const underL: Prof = [{ d: -3.9, y: -ROAD_Y, hex: honey }, { d: -3.9, y: 0, hex: honey }]; const underR: Prof = [{ d: 3.9, y: 0, hex: honey }, { d: 3.9, y: -ROAD_Y, hex: honey }];
  // the plaza (hiroba) in the infield: its access (an opening in the inner rim + a short strip to the plaza floor), the curb ring with an opening, the parking ring; the rim, posts and rail are left out at the opening
  const plan = plazaPlan(c), gap = accessGap(c, plan), gapSeg = (i: number) => inGap(c, gap, i * c.ds), PZ = c.plaza; const ex: THREE.BufferGeometry[] = [], exBrass: THREE.BufferGeometry[] = [];
  { const gapHalf = Math.asin(Math.min(0.9, 2.4 / PZ.r)), phiA = Math.atan2(-plan.u.z, -plan.u.x); const curb = new THREE.TorusGeometry(PZ.r, 0.22, 6, 56, Math.PI * 2 - 2 * gapHalf); curb.rotateX(Math.PI / 2); curb.rotateY(-(phiA + gapHalf)); curb.translate(PZ.cx, ROAD_Y + 0.12, PZ.cz); ex.push(colorGeo(curb, creamTop));
    const e0 = posAt(c, plan.accessS, plan.lane * 3.9), Lg = Math.max(0.6, Math.hypot(PZ.cx - e0.x, PZ.cz - e0.z) - PZ.r + 0.4), nx = -plan.u.z, nz = plan.u.x, y = e0.y + ROAD_Y + 0.025, w = 2.2; const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([e0.x - nx * w, y, e0.z - nz * w, e0.x + nx * w, y, e0.z + nz * w, e0.x + plan.u.x * Lg + nx * w, y, e0.z + plan.u.z * Lg + nz * w, e0.x + plan.u.x * Lg - nx * w, y, e0.z + plan.u.z * Lg - nz * w], 3)); sg.setIndex([0, 2, 1, 0, 3, 2]); sg.computeVertexNormals(); ex.push(colorGeo(sg, '#8a80b4'));
    const ringM = new THREE.TorusGeometry(1.25, 0.06, 5, 24).rotateX(Math.PI / 2).translate(plan.ring.x, ROAD_Y + 0.09, plan.ring.z); exBrass.push(colorGeo(ringM, brassHexC)); }
  const deck = deckParts(c, { spacing: tier === 'low' ? 24 : 16, yBase: SEA_Y, arches: tier !== 'low' });
  const rim = mergeGeometries([ribbon(c, rimL, { flip: true, skip: plan.lane < 0 ? gapSeg : undefined }), ribbon(c, rimR, { skip: plan.lane > 0 ? gapSeg : undefined }), ribbon(c, underL, { skip: plan.lane < 0 ? gapSeg : undefined }), ribbon(c, underR, { skip: plan.lane > 0 ? gapSeg : undefined }), ...ex, ...deck.rest].map(plain))!;
  const rimMesh = new THREE.Mesh(rim, own(bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'rim'))); rimMesh.name = 'rim'; rimMesh.frustumCulled = false; group.add(rimMesh);
  // the viaduct walls: the painted sandstone brick tile (saturnXKtexStone) with box uv from the world position; the plain stone colours show until it has loaded
  { const wg = mergeGeometries(deck.walls.map((g) => boxUV(plain(g), 13)))!, wm = own(bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'deckwall')) as THREE.MeshLambertMaterial; const wmesh = new THREE.Mesh(own(wg), wm); wmesh.name = 'deckWalls'; wmesh.frustumCulled = false; group.add(wmesh);
    if (typeof Image !== 'undefined') new THREE.TextureLoader().load('/saturn/xk/tex-stone.webp', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; wm.map = t; wm.color.set(0xfff4e6); wm.needsUpdate = true; disposables.push(t); }, undefined, () => undefined); }
  // honey-brass posts every 12 u on both sides + a thin rail, and pennant strings between the posts (the genre pastel and cream)
  const brass: THREE.BufferGeometry[] = [], flags: THREE.BufferGeometry[] = []; const brassHex = '#d9ad4b', brass2 = '#f0cf7a'; const step = Math.max(1, Math.round(12 / c.ds)); const np = Math.floor(c.n / step); const pc = ['#f4a6bf', '#a8dcc0', '#f6d98a', '#c3b0e6'];
  for (const side of [-1, 1]) {
    for (let i = 0; i < np; i++) {
      if (side === plan.lane && (inGap(c, gap, i * step * c.ds) || inGap(c, gap, (i + 1) * step * c.ds))) continue; // the opening: no post, no pennants
      const s = i * step * c.ds, p = posAt(c, s, side * 4.2), q = posAt(c, s + step * c.ds, side * 4.2), top = p.y + ROAD_Y + 2.0;
      brass.push(colorGeo(new THREE.CylinderGeometry(0.1, 0.16, 1.9, 6).translate(p.x, top - 1.0, p.z), brassHex), colorGeo(new THREE.SphereGeometry(0.26, 6, 4).translate(p.x, top + 0.1, p.z), brass2));
      // pennants: 3 little triangles hanging from the string between this post and the next
      for (let k = 0; k < 3; k++) { const t0 = (k + 0.15) / 3, t1 = (k + 0.85) / 3, tm = (t0 + t1) / 2; const a = posAt(c, s + step * c.ds * t0, side * 4.2), b = posAt(c, s + step * c.ds * t1, side * 4.2), m = posAt(c, s + step * c.ds * tm, side * 4.2); void q;
        const sag = (t: number) => top - 0.1 - 0.35 * Math.sin(t * Math.PI); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([a.x, sag(t0), a.z, b.x, sag(t1), b.z, m.x, sag(tm) - 0.55, m.z], 3)); tri.setIndex([0, 1, 2]); tri.computeVertexNormals(); flags.push(colorGeo(tri, pc[(i + k) % pc.length])); }
    }
    // the rail: a thin ribbon along the posts at ~1.7 u, brass
    brass.push(colorGeo(ribbon(c, [{ d: side * 4.2 - 0.07, y: 1.7 }, { d: side * 4.2 + 0.07, y: 1.7 }], { flip: side > 0, skip: side === plan.lane ? gapSeg : undefined }), brass2));
  }
  brass.push(...exBrass); const brassMesh = new THREE.Mesh(mergeGeometries(brass.map(plain))!, own(bend(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x665533, side: THREE.DoubleSide }), 'brass'))); brassMesh.name = 'brass'; brassMesh.frustumCulled = false; group.add(brassMesh);
  const flagMesh = new THREE.Mesh(mergeGeometries(flags.map(plain))!, own(bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'flags'))); flagMesh.name = 'pennants'; flagMesh.frustumCulled = false; group.add(flagMesh);
  // the start strip (checkered) on the road at s = 0, and the tonearm gate
  const p0 = sampleAt(c, 0); const strip = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.5).rotateX(-Math.PI / 2), own(bend(new THREE.MeshLambertMaterial({ map: own(checkerTexture()), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'strip'))); strip.name = 'strip'; strip.position.set(p0.x, p0.y + ROAD_Y + 0.02, p0.z); strip.rotation.y = p0.h; strip.frustumCulled = false; group.add(strip);
  const gate = new THREE.Group(); gate.name = 'gate'; gate.position.set(p0.x, p0.y + ROAD_Y, p0.z); gate.rotation.y = p0.h; group.add(gate);
  { // local frame: +z forward, local x = LEFT. The pivot post stands left outside the wall; the arm arches over the lanes to the headshell above the middle lane
    const px = 5.6, parts: THREE.BufferGeometry[] = [];
    parts.push(colorGeo(new THREE.CylinderGeometry(0.55, 0.75, 0.5, 14).translate(px, 0.25, 0), brassHex), colorGeo(new THREE.CylinderGeometry(0.3, 0.4, 3.6, 10).translate(px, 2.1, 0), brass2), colorGeo(new THREE.SphereGeometry(0.5, 12, 8).translate(px, 4.0, 0), brassHex));
    const arm = new THREE.CatmullRomCurve3([new THREE.Vector3(px, 4.0, 0), new THREE.Vector3(px - 1.2, 5.6, 0.2), new THREE.Vector3(px - 4.0, 6.0, 0.4), new THREE.Vector3(px - 5.6, 5.2, 0.2)]);
    parts.push(colorGeo(new THREE.TubeGeometry(arm, 28, 0.15, 7), brass2), colorGeo(new THREE.BoxGeometry(0.9, 0.3, 1.0).translate(px - 5.7, 5.0, 0.2), '#fff1d6'), colorGeo(new THREE.ConeGeometry(0.1, 0.6, 7).rotateX(Math.PI).translate(px - 5.7, 4.6, 0.3), '#9a7a3a'));
    parts.push(colorGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6).rotateZ(Math.PI / 2).translate(px + 1.2, 4.0, 0), brassHex), colorGeo(new THREE.SphereGeometry(0.42, 10, 8).translate(px + 2.2, 4.0, 0), brassHex));
    { const prof: THREE.Vector2[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push(new THREE.Vector2(0.12 + 1.15 * Math.pow(t, 2.1), t * 1.8)); } const horn = new THREE.LatheGeometry(prof, 16); horn.rotateZ(Math.PI / 2 + 0.25); horn.translate(px - 0.4, 4.9, 0); parts.push(colorGeo(horn, '#e3b552')); } // the gramophone horn on the gate post (XC2)
    const m = new THREE.Mesh(mergeGeometries(parts.map(plain))!, own(bend(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x665533 }), 'gate'))); m.name = 'tonearm'; m.frustumCulled = false; m.position.x = -px; m.userData.pivot = true;
    // the pivot is the child's origin: shift so rotating the group tilts about the post (local x was LEFT: the world side is mirrored, see rotation.y above)
    const pivot = new THREE.Group(); pivot.position.set(px, 0, 0); m.position.set(-px, 0, 0); pivot.add(m); gate.add(pivot); gate.userData.pivot = pivot; gate.scale.x = 1;
  }
  // the label in the infield
  // the plaza floor: the Tier A label disc inlaid (the genre's medallion), the genre name plate between the hall and the parking ring, and the HALL at the middle (grows with the works; stage 0 = the foundation only)
  { const lg = new THREE.CircleGeometry(PZ.r, 48).rotateX(-Math.PI / 2);
    const lm = new THREE.Mesh(lg, own(bend(new THREE.MeshLambertMaterial({ map: own(pavingTexture(tint)), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'label'))); lm.position.set(PZ.cx, ROAD_Y + 0.05, PZ.cz); lm.name = 'plazaFloor'; lm.frustumCulled = false; group.add(lm);
    const pm = new THREE.Mesh(new THREE.CircleGeometry(HALL.plateSize, 36).rotateX(-Math.PI / 2), own(bend(new THREE.MeshLambertMaterial({ map: own(labelTexture(genre)), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'labelplate'))); pm.position.set(PZ.cx - plan.u.x * HALL.plateR, ROAD_Y + 0.07, PZ.cz - plan.u.z * HALL.plateR); pm.rotation.y = Math.atan2(-plan.u.x, -plan.u.z); pm.name = 'namePlate'; pm.frustumCulled = false; group.add(pm); }
  const hall = createHall(hallStage); hall.group.position.set(PZ.cx, ROAD_Y + 0.05, PZ.cz); hall.group.rotation.y = Math.atan2(-plan.u.x, -plan.u.z); group.add(hall.group);
  // the cloud SEA under the viaduct (instead of the dunes): a pale lilac-cream plane with a cluster of soft clouds round, sandstone rocks and pastel egg hills standing in it, genre trees in the plaza
  const gN = 10, gS = 900; const gg = new THREE.PlaneGeometry(gS, gS, gN, gN); gg.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(gg, own(bend(new THREE.MeshLambertMaterial({ map: own(seaTexture(15)) }), 'ground'))); ground.name = 'cloudSea'; ground.position.y = SEA_Y; ground.frustumCulled = false; scene.add(ground);
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), cc = new THREE.Color(), rr = rng(c.seed % 9973 + 11); const clear = (x: number, z: number, m: number) => nearestS(c, x, z).dist >= m;
  { const pg = puffCluster(), pmat = own(bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'racepuff')); own(pg); const N = tier === 'low' ? 8 : 16; const puffs = new THREE.InstancedMesh(pg, pmat, N); let n = 0, tries = 0; while (n < N && tries++ < 400) { const x = (rr() - 0.5) * 420, z = (rr() - 0.5) * 420; if (!clear(x, z, 14)) continue; const k = 5 + rr() * 8; mm.compose(new THREE.Vector3(x, SEA_Y + 0.5 + rr() * 3, z), q, new THREE.Vector3(k * 1.3, k * 0.6, k)); puffs.setMatrixAt(n++, mm); } puffs.count = n; puffs.name = 'racePuffs'; puffs.frustumCulled = false; scene.add(puffs); }
  const rockG = new THREE.CylinderGeometry(0.62, 1, 1, 7, 2); { const pp = rockG.attributes.position; const r = rng(3); for (let i = 0; i < pp.count; i++) { const kk = 0.82 + r() * 0.36; pp.setX(i, pp.getX(i) * kk); pp.setZ(i, pp.getZ(i) * kk); } rockG.translate(0, 0.5, 0); if (tx) { const [u0, v0, du, dv] = cellRect(3, 2, 0), uv = rockG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * du, v0 + uv.getY(i) * dv); } }
  const spots: { x: number; z: number; s: number }[] = []; { let tries = 0; while (spots.length < (tier === 'low' ? 8 : 18) && tries++ < 400) { const x = (rr() - 0.5) * 520, z = (rr() - 0.5) * 520, s = 0.5 + rr() * 0.9; if (!clear(x, z, 34 + s * 8)) continue; spots.push({ x, z, s }); } }
  const rocks = new THREE.InstancedMesh(own(rockG), own(bend(new THREE.MeshLambertMaterial(tx ? { color: 0xf3e6dc, map: tx.strata } : { color: 0xffffff }), 'mesa')), Math.max(1, spots.length));
  spots.forEach((p, i) => { const h = 14 + p.s * 14, w = 8 + p.s * 6; mm.compose(new THREE.Vector3(p.x, SEA_Y - 2, p.z), q.setFromEuler(new THREE.Euler(0, rr() * 6, 0)), new THREE.Vector3(w, h, w)); rocks.setMatrixAt(i, mm); cc.set(rr() < 0.5 ? '#ecc3a0' : '#f0cdb0').offsetHSL(0, 0, (rr() - 0.5) * 0.05); rocks.setColorAt(i, cc); }); rocks.count = spots.length; rocks.name = 'mesas'; rocks.frustumCulled = false; scene.add(rocks);
  // the painted kit: the mesa cluster (saturnXKTrocks, 1 draw, instanced; the low-poly LOD) replaces the drawn mesas once loaded, and the gramophone gate (saturnXKThgate) the tonearm gate; both stay procedural if the files are missing
  let dead = false; const rockMat = rocks.material as THREE.MeshLambertMaterial;
  void loadKit('rocks-lo').then((k) => { if (!k || dead) return; (rocks as unknown as THREE.InstancedMesh<THREE.BufferGeometry>).geometry = k.geo; rockMat.map = k.map; rockMat.color.set(0xffffff); rockMat.needsUpdate = true; const n = Math.min(spots.length, tier === 'low' ? 3 : 6); spots.slice(0, n).forEach((p, i) => { const sc = (9 + p.s * 9) / Math.max(0.1, k.size.y); mm.compose(new THREE.Vector3(p.x, SEA_Y - 1.5, p.z), q.setFromEuler(new THREE.Euler(0, p.s * 40, 0)), new THREE.Vector3(sc, sc, sc)); rocks.setMatrixAt(i, mm); cc.set(0xffffff); rocks.setColorAt(i, cc); }); rocks.count = n; rocks.instanceMatrix.needsUpdate = true; if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true; });
  void loadKit('hgate-lo').then((k) => { if (!k || dead) return; const mat = new THREE.MeshLambertMaterial({ map: k.map, side: THREE.DoubleSide }), gm = new THREE.Mesh(k.geo, bend(mat, 'kitgate')); const w = 9.6 / Math.max(0.1, k.size.z); gm.scale.setScalar(w); gm.rotation.y = Math.PI / 2; /* the piece is modelled facing +x */ gm.name = 'kitGate'; gm.frustumCulled = false; gate.add(gm); disposables.push(mat); const piv = gate.userData.pivot as THREE.Object3D | undefined; if (piv) piv.visible = false; strip.visible = false; });

  if (tier !== 'low') { const eg = eggHill(), em = own(bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'raceegg')); own(eg); const eggs = new THREE.InstancedMesh(eg, em, 7); let n = 0, tries = 0; while (n < 7 && tries++ < 300) { const x = (rr() - 0.5) * 420, z = (rr() - 0.5) * 420; if (!clear(x, z, 30)) continue; const w = 6 + rr() * 6; mm.compose(new THREE.Vector3(x, SEA_Y - 1, z), q, new THREE.Vector3(w, w * 1.1, w)); eggs.setMatrixAt(n++, mm); } eggs.count = n; eggs.name = 'raceEggs'; eggs.frustumCulled = false; scene.add(eggs); }
  // the plaza trees (pink blossom / evergreen / autumn / lilac by genre): instanced round and cone crowns, tinted per instance
  { const tt = TREE_TINT[TREE_OF[genre ?? 'food']], plan2 = treePlan(c, tier === 'low' ? 5 : 9); for (const kind of ['round', 'cone'] as const) { const list = plan2.filter((t) => t.kind === kind); if (!list.length) continue; const tg = treeGeo(kind), tm = own(bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'tree' + kind)); own(tg); const im = new THREE.InstancedMesh(tg, tm, list.length); list.forEach((t, i) => { mm.compose(new THREE.Vector3(t.x, ROAD_Y + 0.05, t.z), q.setFromEuler(new THREE.Euler(0, (i * 1.7) % 6, 0)), new THREE.Vector3(t.size * 1.4, t.size * 1.4, t.size * 1.4)); im.setMatrixAt(i, mm); cc.set(t.pick ? tt.crown2 : tt.crown); im.setColorAt(i, cc); }); im.name = 'plazaTrees-' + kind; im.frustumCulled = false; group.add(im); } }
  let dip = 0; let gateT = 0;
  return {
    scene, sky, fog, course: c, group, gate, plan, hall, setHallStage: (st) => hall.setStage(st),
    dipGate() { dip = 1; gateT = 0; },
    update(time, cam, focus) { updateSky(sky, cam); BEND.uFocus.value.set(focus.x, focus.z); if (dip > 0) { gateT += 1 / 60; dip = Math.max(0, 1 - gateT / 0.5); const a = Math.sin(Math.min(1, gateT / 0.5) * Math.PI) * (2 * Math.PI / 180); (gate.userData.pivot as THREE.Group).rotation.z = a; } void time; },
    dispose() { dead = true; hall.dispose(); for (const d of disposables) d.dispose(); for (const o of [roadMesh, rimMesh, brassMesh, flagMesh, strip, gate]) o.traverse((x) => { const mm2 = x as THREE.Mesh; if (mm2.isMesh) { mm2.geometry.dispose(); const m2 = mm2.material as THREE.Material; if (m2 !== roadMesh.material) m2.dispose(); } }); ground.geometry.dispose(); (sky.material as THREE.Material).dispose(); sky.geometry.dispose(); },
  };
}
export { ROAD_Y, tangentAt, normalAt, COURSE };
