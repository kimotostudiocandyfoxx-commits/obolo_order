// The START MEADOW of My Saturn (goal painting saturnG1): a painted record-groove road from the ramp foot to the camera (S-curve, wide at the bottom), record-label discs lying on it, and layers of painted cut-out cards (saturnN1 / saturnN3 sheets) filling both sides. Everything is instanced: 1 road draw, 1 disc draw, 1 card draw per sheet.
import * as THREE from 'three';
import { BEND } from '@/components/meadow/look';
import { SATURN_BASE } from '@/lib/saturn/trike';

/** [x, y, w, h] in atlas fractions (y from the top), wh = world height of a card of scale 1 */
export type CardRect = { r: [number, number, number, number]; wh: number; aspectPx: [number, number] };
/** the road centre line: x as a function of z (z0 = the ramp foot). S-curve: wide swing at the bottom */
export const roadX = (z: number, z0: number) => { const t = Math.max(0, z - z0); const e = Math.min(1, t / 5), f = 1 - Math.min(1, Math.max(0, (z - 26) / 10)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (z - 26) / 10))) ; return e * f * (3.4 * Math.sin(t * 0.19 - 0.3) + 0.5 * Math.sin(t * 0.07)); }; /* the swing dies out towards the camera: the road ends centred and wide at the bottom edge */
export const ROAD_HALF = (z: number, z0: number) => 1.9 + Math.min(1.3, Math.max(0, z - z0) * 0.09); /* widens towards the camera */

let _roadTex: THREE.CanvasTexture | null = null;
/** painted vinyl road strip (fallback drawn on a canvas; replaced by public/saturn/road-strip.webp when present): dusk purple, fine curved grooves, cream kerb with a thin brown outline */
function roadTexture(): THREE.Texture {
  if (_roadTex) return _roadTex;
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = '#8f7fa6'; g.fillRect(0, 0, W, H);
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) { const x = 26 + r() * (W - 52), a = 0.05 + r() * 0.12; g.strokeStyle = r() < 0.5 ? `rgba(255,240,255,${a})` : `rgba(70,50,100,${a})`; g.lineWidth = 0.6 + r() * 1.2; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 14 * (r() - 0.5), H * 0.3, x - 14 * (r() - 0.5), H * 0.7, x, H); g.stroke(); }
  for (const sx of [0, 1]) { const x0 = sx ? W - 26 : 0; g.fillStyle = '#f3e2bd'; g.fillRect(x0, 0, 26, H); g.strokeStyle = 'rgba(120,85,50,0.55)'; g.lineWidth = 2; g.beginPath(); const xe = sx ? W - 26 : 26; g.moveTo(xe, 0); g.lineTo(xe, H); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return (_roadTex = t);
}
let _discTex: THREE.CanvasTexture | null = null;
/** a record seen from above: grooved vinyl ring, paper label, spindle hole (white-ish so the instance colour tints the label) */
function discTexture(): THREE.Texture {
  if (_discTex) return _discTex;
  const S = 256, c = document.createElement('canvas'); c.width = S; c.height = S; const g = c.getContext('2d')!; g.clearRect(0, 0, S, S);
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.fill();
  g.fillStyle = '#ece4f4'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 10, 0, 7); g.fill();
  for (let rr = 62; rr < S / 2 - 12; rr += 5) { g.strokeStyle = `rgba(120,100,150,${0.16 + 0.12 * Math.sin(rr)})`; g.lineWidth = 1.2; g.beginPath(); g.arc(S / 2, S / 2, rr, 0, 7); g.stroke(); }
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(S / 2, S / 2, 52, 0, 7); g.fill();
  g.strokeStyle = 'rgba(140,100,70,0.6)'; g.lineWidth = 2; g.beginPath(); g.arc(S / 2, S / 2, 52, 0, 7); g.stroke();
  g.fillStyle = '#6b5a7e'; g.beginPath(); g.arc(S / 2, S / 2, 7, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (_discTex = t);
}

export type MeadowCtx = { plates?: { cx: number; cz: number; R: number }[]; scene: THREE.Scene; bendAll: (o: THREE.Object3D) => void; rng: (seed: number) => () => number; z0: number; /** free spot? (not on a record / the ramp / the sofa) */ ok: (x: number, z: number) => boolean; gone: () => boolean };
export type CardSheet = { url: string; size: [number, number]; rects: CardRect[]; /** instances: sheet rect index, x, z, scale */ cards: { t: number; x: number; z: number; k: number; y?: number }[]; name: string };

/** ONE instanced billboard draw for a sheet: y-billboards standing on the ground, alpha-cut, bent with the planet */
export function cardMesh(scene: THREE.Scene, sh: CardSheet): THREE.InstancedMesh {
  const tex = new THREE.TextureLoader().load(`${SATURN_BASE}/${sh.url}`); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const qg = new THREE.PlaneGeometry(1, 1), rect = new Float32Array(sh.cards.length * 4);
  const cm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: tex }, uBend: BEND.uBend, uFocus: BEND.uFocus },
    vertexShader: `uniform float uBend; uniform vec2 uFocus; attribute vec4 aRect; varying vec2 vUv; void main(){ vUv = aRect.xy + uv * aRect.zw; vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vec2 bd = c.xz - uFocus; c.y -= uBend * dot(bd, bd); vec2 sc = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); vec3 r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); float fk = smoothstep(7.0, 13.0, distance(c.xyz, cameraPosition)); /* cards right on the camera melt away */ vec3 w = c.xyz + (r * position.x * sc.x + vec3(0.0, position.y + 0.5, 0.0) * sc.y) * fk; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.45) discard; vec3 g = pow(t.rgb, vec3(1.08)) * 1.04; float gl = dot(g, vec3(0.3, 0.59, 0.11)); g = mix(vec3(gl), g, 1.1); gl_FragColor = vec4(g * vec3(1.0, 0.975, 0.93), 1.0); /* colour grade: a touch deeper and livelier, as in the Uranus recipe */\n#include <colorspace_fragment>\n}` });
  const ci = new THREE.InstancedMesh(qg, cm, sh.cards.length), M = new THREE.Matrix4();
  sh.cards.forEach((cd, n) => { const rc = sh.rects[cd.t], [rx, ry, rw, rh] = rc.r, h = rc.wh * cd.k, wd = (h * (rw * rc.aspectPx[0])) / (rh * rc.aspectPx[1]); M.compose(new THREE.Vector3(cd.x, cd.y ?? 0.12, cd.z), new THREE.Quaternion(), new THREE.Vector3(((n * 2654435761) >>> 0) % 2 ? wd : -wd, h, 1)); /* half of them mirrored */ ci.setMatrixAt(n, M); rect.set([rx, 1 - ry - rh, rw, rh], n * 4); });
  qg.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4)); ci.frustumCulled = false; ci.name = sh.name; scene.add(ci); return ci;
}

/** N1 sheet rects (saturnN1, 3x3 keyed at public/saturn/cards.webp) */
export const N1_RECTS: CardRect[] = ([[0.0625, 0.0381, 0.252, 0.2943, 1.7], [0.3643, 0.0395, 0.2715, 0.2928, 1.4], [0.6904, 0.0146, 0.2227, 0.3177, 5.6], [0.1123, 0.3997, 0.167, 0.265, 3.3], [0.4297, 0.3587, 0.1494, 0.306, 2.7], [0.7432, 0.3734, 0.1729, 0.2914, 2.0], [0.0645, 0.7072, 0.248, 0.2387, 1.3], [0.3799, 0.7145, 0.2539, 0.2255, 1.3], [0.7178, 0.694, 0.1875, 0.2474, 0.9]] as number[][]).map((a) => ({ r: [a[0], a[1], a[2], a[3]], wh: a[4], aspectPx: [1024, 683] }));
/** N3 sheet rects (saturnN3, 4x3 keyed at public/saturn/cards3.webp) */
export const N3_RECTS: CardRect[] = ([[0.0225, 0.063, 0.2275, 0.2445, 3.0], [0.2764, 0.06, 0.2168, 0.246, 3.0], [0.5156, 0.0615, 0.2295, 0.2518, 3.0], [0.7666, 0.1303, 0.209, 0.1669, 1.3], [0.0234, 0.4378, 0.2266, 0.1728, 1.4], [0.3389, 0.3324, 0.1523, 0.3177, 3.2], [0.5674, 0.3807, 0.1104, 0.2635, 2.2], [0.75, 0.3499, 0.2324, 0.2943, 2.2], [0.0234, 0.716, 0.2266, 0.202, 1.3], [0.2871, 0.6676, 0.2129, 0.2767, 1.8], [0.5352, 0.694, 0.1982, 0.246, 1.5], [0.7598, 0.6691, 0.207, 0.2826, 4.4]] as number[][]).map((a) => ({ r: [a[0], a[1], a[2], a[3]], wh: a[4], aspectPx: [1024, 683] }));
export const N3 = { DUNE_L: 0, DUNE_M: 1, DUNE_Y: 2, FENCE: 3, FENCE_V: 4, NOTE: 5, NOTE_S: 6, BLOSSOM: 7, PATCH: 8, LAVENDER: 9, MUSH: 10, SAKURA: 11 } as const;
export const N1 = { BUSH: 0, FLOWER: 1, TREE: 2, TREE_S: 3, LAMP: 4, SIGN: 5, TUFT: 6, PEBBLES: 7, SHELL: 8 } as const;

export function buildStartMeadow(c: MeadowCtx): void {
  const { scene, z0 } = c, seg = 64, z1 = 72, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  /* road: 2 verts per row, uv.y along the length, 6.5 u per tile */
  for (let k = 0; k <= seg; k++) { const z = z0 + ((z1 - z0) * k) / seg, cx = roadX(z, z0), w = ROAD_HALF(z, z0) + 0.5; pos.push(cx - w, 0.05, z, cx + w, 0.05, z); uv.push(0, (z - z0) / 6.5, 1, (z - z0) / 6.5); if (k) { const a = (k - 1) * 2, b = k * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(idx); pg.computeVertexNormals();
  const road = new THREE.MeshBasicMaterial({ map: roadTexture(), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, color: 0xf2ecf6 });
  const pm = new THREE.Mesh(pg, road); pm.name = 'start-path'; pm.frustumCulled = false; c.bendAll(pm); scene.add(pm);
  new THREE.TextureLoader().load(`${SATURN_BASE}/road-strip.webp`, (t) => { if (c.gone()) { t.dispose(); return; } t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; road.map = t; road.needsUpdate = true; }, undefined, () => { /* keep the canvas road */ });
  /* record labels lying on the road */
  const nd = 3, dg = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), dm = new THREE.InstancedMesh(dg, new THREE.MeshBasicMaterial({ map: discTexture(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), nd), M = new THREE.Matrix4(), C = new THREE.Color(), pal = ['#f4b3c8', '#fbd77f', '#b9a4e8', '#a9d9c4', '#fff1ea', '#f6c6a4'];
  for (let n = 0; n < nd; n++) { const z = z0 + 2.4 + n * 2.3, x = roadX(z, z0) + (n % 2 ? 0.9 : -0.9) * (1 + (z - z0) * 0.02), sc = 0.62 + (z - z0) * 0.022; M.compose(new THREE.Vector3(x, 0.09, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, n * 1.3, 0)), new THREE.Vector3(sc, 1, sc)); dm.setMatrixAt(n, M); dm.setColorAt(n, C.set(pal[n % pal.length])); }
  dm.frustumCulled = false; dm.name = 'steps'; c.bendAll(dm); scene.add(dm);
  /* layers of cards: near corners (large), the verges along the road, the mid field, the far field, the cottages' gardens */
  const cr = c.rng(33), cards: CardSheet['cards'] = [], cards3: CardSheet['cards'] = [], put = (t: number, x: number, z: number, k: number, gap = 0, sh: 1 | 3 = 1) => { if (!c.ok(x, z)) return false; for (const o of cards) if (Math.hypot(o.x - x, o.z - z) < gap) return false; for (const o of cards3) if (Math.hypot(o.x - x, o.z - z) < gap) return false; (sh === 1 ? cards : cards3).push({ t, x, z, k }); return true; };
  const side = () => (cr() < 0.5 ? -1 : 1), pick = <T,>(a: T[]) => a[Math.floor(cr() * a.length)], rx = (z: number) => roadX(Math.max(z, z0), z0), rh = (z: number) => ROAD_HALF(Math.max(z, z0), z0);
  for (const [z, off, t] of [[36, 3.4, N3.DUNE_M], [40.5, 3.0, N3.DUNE_Y], [35.5, 3.4, N3.DUNE_L]] as const) put(t, rx(z) + (t === N3.DUNE_L ? -1 : 1) * (rh(z) + off), z, 1.3, 2, 3); /* a dune on each side at the road edge */
  for (let z = 33; z < 42; z += 4.6) for (const sd of [-1, 1]) put(((z > 37 ? 1 : 0) + (sd > 0 ? 1 : 0)) % 2 ? N3.NOTE : N3.NOTE_S, rx(z) + sd * (rh(z) + 1.1), z + (sd > 0 ? 0 : 1.2), 1.2, 2.5, 3); /* lanterns on stumps right at the road edge (what the phone sees) */
  for (let z = 8; z < 34; z += 2.6) for (const sd of [-1, 1]) put(pick([N3.DUNE_L, N3.DUNE_M, N3.DUNE_Y]), sd * (13 + cr() * 9), z + cr() * 2, 1.0 + cr() * 0.6, 5, 3); /* striped dunes, far field */
  for (let z = 31; z < 42; z += 3.4) for (const sd of [-1, 1]) put(pick([N3.DUNE_L, N3.DUNE_M, N3.DUNE_Y]), rx(z) + sd * (rh(z) + 2.8 + cr() * 2.4), z, 1.1 + cr() * 0.5, 4.2, 3); /* big dunes in the lower corners */
  for (let z = z0 + 3; z < 42; z += 6) for (const sd of [-1, 1]) put((Math.floor(z / 6) + (sd > 0 ? 1 : 0)) % 2 ? N3.NOTE : N3.NOTE_S, rx(z) + sd * (rh(z) + 3.2), z + 0.4, 1.1 + (z - z0) * 0.03, 3, 3); /* note-shaped lanterns on stumps */
  for (let z = z0 + 1.2; z < 35; z += 3.2) for (const sd of [-1, 1]) put(cr() < 0.5 ? N3.FENCE : N3.FENCE_V, rx(z) + sd * (rh(z) + 1.6), z, 0.85, 1.2, 3); /* fence along the curve */
  for (let z = 33; z < 42; z += 1.2) for (const sd of [-1, 1]) { const o = rh(z) + 3.5 + cr() * 6; put(pick([N3.BLOSSOM, N3.PATCH, N3.LAVENDER, N3.MUSH, N3.PATCH]), rx(z) + sd * o, z + cr(), 1.0 + cr() * 0.7, 1.0, 3); } /* lower corners: blossoms, flowers, mushrooms */
  for (let z = z0 + 1; z < 40; z += 0.7) { const sd = side(), o = rh(z) + 2.2 + cr() * 3; if (cr() < 0.6) put(pick([N3.PATCH, N3.LAVENDER, N3.MUSH, N3.BLOSSOM]), rx(z) + sd * o, z, 0.7 + cr() * 0.5, 0.7, 3); else put(pick([N1.FLOWER, N1.TUFT, N1.BUSH]), rx(z) + sd * o, z, 0.8 + cr() * 0.4, 0.6); }
  for (let z = z0 - 10; z < 40; z += 1.3) for (const sd of [-1, 1]) { const o = rh(z) + 4 + cr() * 10; if (cr() < 0.5) put(pick([N3.BLOSSOM, N3.SAKURA, N3.PATCH, N3.LAVENDER]), rx(z) + sd * o, z + cr(), 0.8 + cr() * 0.7, 1.0, 3); else put(pick([N1.BUSH, N1.FLOWER, N1.TREE_S, N1.PEBBLES]), rx(z) + sd * o, z + cr(), 0.9 + cr() * 0.7, 1.0); }
  for (let z = 6; z < 38; z += 2.4) for (const sd of [-1, 1]) { const o = (z < 26 ? 19 : 9) + cr() * 9; /* keep the place labels readable: no trees in front of the record plates at the sides */ if (cr() < 0.5) put(N3.SAKURA, sd * o, z + cr() * 2, 0.8 + cr() * 0.5, 4, 3); else put(pick([N1.TREE, N1.TREE_S]), sd * o, z + cr() * 2, 0.7 + cr() * 0.5, 4); }
  for (let z = 32.5; z < 42; z += 0.5) for (const sd of [-1, 1]) { const o = rh(z) + 0.5 + cr() * 3.2; put(pick([N3.LAVENDER, N3.PATCH, N3.MUSH, N3.LAVENDER, N3.BLOSSOM, N3.PATCH]), rx(z) + sd * o, z, 0.9 + cr() * 0.5, 0.55, 3); } /* the phone's lower corners: lavender, flowers, mushrooms at the road edge */
  for (let z = 15; z < 33; z += 1.6) for (const sd of [-1, 1]) { const o = 6.8 + cr() * 8; const r = cr(); if (r < 0.34) put(N3.SAKURA, sd * o, z + cr(), 0.9 + cr() * 0.5, 2, 3); else if (r < 0.6) put(pick([N3.DUNE_L, N3.DUNE_M, N3.DUNE_Y]), sd * (o + 2), z + cr(), 0.8 + cr() * 0.5, 3.5, 3); else put(pick([N3.BLOSSOM, N3.LAVENDER, N3.PATCH, N3.MUSH]), sd * (o - 1.5), z + cr(), 0.9 + cr() * 0.5, 1.2, 3); } /* beside the ramp: blossom trees, dunes and flowers (also the race background behind the bridge) */
  { const pls = c.plates ?? []; if (pls.length) { const st = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.85, 0.95, 0.1, 20), new THREE.MeshLambertMaterial({ color: 0xf6e9cf }), pls.length), Ms = new THREE.Matrix4(); pls.forEach((pl, n) => { Ms.compose(new THREE.Vector3(pl.cx, 0.35, pl.cz + 2.75), new THREE.Quaternion(), new THREE.Vector3(0.7, 1, 0.5)); st.setMatrixAt(n, Ms); }); st.frustumCulled = false; st.name = 'oshi-steps'; c.bendAll(st); scene.add(st); } } /* one flat step at each door */
  /* each favourite record: a ring of low flowers round the cottage's foot (on the record's label) and one flat step at the door; the door side (south, +z) stays open */
  for (const pl of c.plates ?? []) { const pr = c.rng(Math.floor(pl.cx * 3 + pl.cz * 5 + 7)); for (let n = 0; n < 13; n++) { const a = (n / 13) * Math.PI * 2 + 0.2; if (Math.cos(a) > 0.82) continue; const d = 2.5 + pr() * 0.5; cards3.push({ t: [N3.PATCH, N3.LAVENDER, N3.PATCH, N3.MUSH][n % 4], x: pl.cx + Math.sin(a) * d, z: pl.cz + Math.cos(a) * d, k: 0.34 + pr() * 0.14, y: 0.32 }); } }
  /* the oshi places: each favourite record gets its own garden ring (trees, dunes, blossoms, flowers, lanterns) so arriving there looks like the start view */
  for (const pl of c.plates ?? []) { const pr = c.rng(Math.floor(pl.cx * 7 + pl.cz * 13 + 101)); const pk = <T,>(a: T[]) => a[Math.floor(pr() * a.length)]; for (let n = 0; n < 30; n++) { const a = pr() * Math.PI * 2, d = pl.R + 2.5 + pr() * 9, x = pl.cx + Math.cos(a) * d, z = pl.cz + Math.sin(a) * d; const r = pr(); if (z > pl.cz - 1 && Math.abs(x - pl.cx) < 9) continue; /* the place view looks from the south: keep that side open, trees only at the sides and behind */ if (r < 0.13) put(N3.SAKURA, x, z, 0.8 + pr() * 0.5, 2.2, 3); else if (r < 0.22) put(pk([N1.TREE, N1.TREE_S]), x, z, 0.8 + pr() * 0.5, 2.2, 1); else if (r < 0.4) put(pk([N3.DUNE_L, N3.DUNE_M, N3.DUNE_Y]), x, z, 0.8 + pr() * 0.5, 3.5, 3); else if (r < 0.52) put(pk([N3.NOTE, N3.NOTE_S]), x, z, 1.0 + pr() * 0.3, 3, 3); else put(pk([N3.PATCH, N3.LAVENDER, N3.MUSH, N3.BLOSSOM, N3.PATCH]), x, z, 0.8 + pr() * 0.5, 1.2, 3); } }
  for (const [cx, cz] of [[-13, -15], [14, -14]]) /* blossom trees and dunes only (the oshi cottages stand at their own records) */ for (let n = 0; n < 9; n++) { const a = cr() * 6.28, d = 3 + cr() * 5; if (cr() < 0.5) put(pick([N3.SAKURA, N3.BLOSSOM, N3.PATCH]), cx + Math.cos(a) * d, cz - 1.5 - Math.abs(Math.sin(a)) * d * 0.7, 0.8 + cr() * 0.6, 1.5, 3); else put(pick([N1.TREE, N1.TREE_S, N1.FLOWER]), cx + Math.cos(a) * d, cz - 1.5 - Math.abs(Math.sin(a)) * d * 0.7, 0.7 + cr() * 0.6, 1.5); }
  cardMesh(scene, { url: 'cards3.webp', size: [1024, 683], rects: N3_RECTS, cards: cards3, name: 'start-cards3' });
  cardMesh(scene, { url: 'cards.webp', size: [1024, 683], rects: N1_RECTS, cards, name: 'start-cards' });
}
