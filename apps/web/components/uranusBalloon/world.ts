import * as THREE from 'three';
import { kFor } from '@/lib/planet/sphereGround';
import type { QualityTier } from '@/lib/perf/qualityTier';
import { GROWTH_SCALE, MY, OSHI_SITES, RIDER_H, hasPart } from '@/lib/uranusBalloon/config';
import { FENCES, MOORINGS, PADS, SEATS, SEAT_R, cards, stoneDist, type Card, type CardKind } from '@/lib/uranusBalloon/layout';
import { uranusKnobs, uranusTier } from '@/lib/uranusBalloon/tier';
import { PLANET, ball, bendRigid, curve, finish, loadModel, merge, paintMat, post, rope, sag, texture, type Model } from './kit';
import { createOshi, type OshiSet } from './oshi';

/**
 * The world of My Uranus after the goal paintings uranusG1 (layout) and uranusG2 (start view): a small cloud planet (sphere ground), stone paths through blue-mint moss, cloud banks, painted bushes, pots and plinths, rope fences, My Balloon in the middle and the
 * 8 推しのバルーン. Everything visible is a painted model, a painted cut-out or a painted tile; code only places it. Unlit materials, no glow.
 */
export const URANUS_K = kFor(RIDER_H, 1.3);
const B = '/uranus-balloon/';
/** cards.webp: x, y, w, h (fractions, top-left), aspect (scripts/profileart/uranus-cards.py prints them) */
const RECT: Record<CardKind, readonly [number, number, number, number, number]> = { cloudWide: [0.0039, 0.0039, 0.4922, 0.2041, 2.416], cloudTall: [0.5039, 0.0039, 0.3779, 0.2422, 1.559], cloudPuff: [0.0039, 0.2539, 0.3027, 0.2422, 1.252], cloudFlat: [0.5039, 0.2539, 0.4922, 0.124, 3.983], islet: [0.0039, 0.5039, 0.3369, 0.2422, 1.393], plinth: [0.5039, 0.5039, 0.3545, 0.2422, 1.463], pots: [0.0039, 0.7539, 0.3574, 0.2422, 1.474], bush: [0.5039, 0.7539, 0.46, 0.2422, 1.898] };

/** all painted cut-outs in one draw (a card that stands right between the camera and the visitor folds down): a unit card (foot in the middle), instance rect; alpha test + alpha-to-coverage = soft edges without sorting */
function cardMesh(tex: THREE.Texture, n: number, name: string, bent: boolean, sway: { value: number }): THREE.InstancedMesh {
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); g.deleteAttribute('normal'); g.setAttribute('iRect', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('iSway', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
  const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, ...(bent ? { alphaTest: 0.45 } : { transparent: true, depthWrite: false }) }); m.alphaToCoverage = bent;
  m.onBeforeCompile = (sh) => { sh.uniforms.uSway = sway; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iRect;\nattribute float iSway;\nuniform float uSway;').replace('#include <begin_vertex>', `#include <begin_vertex>
vMapUv = vec2(iRect.x + uv.x * iRect.z, iRect.y + (1.0 - uv.y) * iRect.w);
${bent ? 'vec2 fd = instanceMatrix[3].xz - uFocus; float side = abs(fd.x) - 0.5 * instanceMatrix[0].x; transformed.y *= 1.0 - smoothstep(0.8, 2.2, fd.y) * (1.0 - smoothstep(13.0, 15.0, fd.y)) * (1.0 - smoothstep(0.7, 1.4, side));' : ''}
transformed.x += sin(uSway + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z) * iSway * uv.y * uv.y;`); };
  if (bent) curve(m, 'ub-card'); else m.customProgramCacheKey = () => 'ub-sky-card'; const im = new THREE.InstancedMesh(g, m, n); im.name = name; im.frustumCulled = false; return im;
}
const setRect = (im: THREE.InstancedMesh, i: number, k: CardKind, flip: boolean) => { const [x, y, w, h] = RECT[k]; (im.geometry.attributes.iRect as THREE.InstancedBufferAttribute).setXYZW(i, flip ? x + w : x, y, flip ? -w : w, h); (im.geometry.attributes.iSway as THREE.InstancedBufferAttribute).setX(i, k === 'bush' ? 0.018 : 0); };

function skyDome(tex: THREE.Texture): THREE.Mesh {
  const g = new THREE.SphereGeometry(700, 32, 16), p = g.attributes.position, uv = g.attributes.uv; // three turns of the 2:1 panorama; elevation -36..+42 degrees = the picture, above it the top colour goes on
  for (let i = 0; i < p.count; i++) { const el = (Math.asin(Math.max(-1, Math.min(1, p.getY(i) / 700))) * 180) / Math.PI; uv.setXY(i, uv.getX(i) * 3, 1 - Math.max(0.004, Math.min(0.996, (el + 36) / 78))); }
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false, color: '#f8fbff' })); m.name = 'sky'; m.renderOrder = -10; m.frustumCulled = false; return m;
}
const HALF = 84;
/** R = signed distance to the stones (0.5 = the edge, +-4 units), G = where the cloud floor lies */
function groundMask(): THREE.DataTexture {
  const N = 320, d = new Uint8Array(N * N * 4); const nz = (x: number, z: number) => 0.5 + 0.22 * Math.sin(x * 0.21 + Math.sin(z * 0.13) * 1.7) + 0.2 * Math.sin(z * 0.19 + Math.sin(x * 0.17 + 2) * 1.5) + 0.1 * Math.sin((x - z) * 0.41);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ((i + 0.5) / N * 2 - 1) * HALF, z = ((j + 0.5) / N * 2 - 1) * HALF, r = Math.hypot(x, z), s = r < 60 || Math.abs(x) < 6 ? stoneDist(x, z) : 9; let c = nz(x, z) * 0.62 + Math.max(0, Math.min(1, (r - 36) / 14)) * 0.75 - Math.max(0, 1 - Math.hypot(x, z - 6) / 16) * 0.25; if (s < 1.6) c -= (1.6 - s) * 0.3; const o = (j * N + i) * 4; d[o] = Math.max(0, Math.min(255, (0.5 + s / 8) * 255)); d[o + 1] = Math.max(0, Math.min(255, c * 255)); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function groundMesh(): THREE.Mesh {
  const n = 42, g = new THREE.PlaneGeometry(HALF * 2, HALF * 2, n, n); g.rotateX(-Math.PI / 2); g.deleteAttribute('normal'); const rep = THREE.RepeatWrapping;
  const U = { uC: { value: texture(B + 'g-cloud.webp', { repeat: rep }) }, uG: { value: texture(B + 'g-moss.webp', { repeat: rep }) }, uS: { value: texture(B + 'g-stone.webp', { repeat: THREE.MirroredRepeatWrapping }) }, uK: { value: groundMask() } }; const m = new THREE.MeshBasicMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;\nvarying float vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz; vD = length(position.xz - uFocus);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uC, uG, uS, uK;\nvarying vec2 vW;\nvarying float vD;').replace('#include <map_fragment>', `
      vec4 k = texture2D(uK, vW / ${(HALF * 2).toFixed(1)} + 0.5); vec3 cl = texture2D(uC, vW / 15.0).rgb, mo = texture2D(uG, vW / 6.4).rgb, st = texture2D(uS, vW / 8.0 + vec2(0.37, 0.21)).rgb;
      float d = (k.r - 0.5) * 8.0, gap = smoothstep(-0.02, 0.05, st.g - st.r); mo = mix(mo, mo * vec3(0.99, 1.04, 0.86), 0.9); float near = smoothstep(1.3, 0.0, d); mo *= 1.0 - 0.1 * near;
      float cm = smoothstep(0.5, 0.6, k.g + (dot(cl, vec3(0.333)) - 0.72) * 0.55); vec3 c = mix(mo, cl * 1.02, cm); float pm = smoothstep(0.07, -0.05, d + gap * 1.15 + (mo.g - 0.5) * 0.9 - 0.1); c = mix(c, mix(st, vec3(dot(st, vec3(0.333))) * vec3(1.13, 1.02, 0.88), 0.45) * mix(vec3(1.03, 1.0, 0.97), vec3(0.93, 1.06, 0.9), gap), pm);
      float limb = smoothstep(20.0, 62.0, vD); c = mix(c, vec3(0.66, 0.71, 0.95), limb * 0.5); diffuseColor.rgb = c;`);
  }; for (const t of [U.uC, U.uG, U.uS]) t.value.anisotropy = 8; curve(m, 'ub-ground'); const o = new THREE.Mesh(g, m); o.name = 'ground'; o.frustumCulled = false; return o;
}
function shadowMesh(n: number): THREE.InstancedMesh {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(96,104,158,0.5)'); r.addColorStop(0.55, 'rgba(96,104,158,0.28)'); r.addColorStop(1, 'rgba(96,104,158,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const q = new THREE.PlaneGeometry(2, 2); q.rotateX(-Math.PI / 2); const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec2 fd = instanceMatrix[3].xz - uFocus; float wd = instanceMatrix[0].x; transformed.xz *= 1.0 - step(wd, 3.2) * smoothstep(0.8, 2.2, fd.y) * (1.0 - smoothstep(13.0, 15.0, fd.y)) * (1.0 - smoothstep(0.7, 1.4, abs(fd.x) - 0.9 * wd));'); }; // the shadow goes with its card when the card folds down
  const im = new THREE.InstancedMesh(q, curve(m, 'ub-shadow'), n); im.name = 'shadows'; im.frustumCulled = false; im.renderOrder = 1; return im;
}
/** rope fences with brass caps: one merged mesh */
function fences(): THREE.BufferGeometry {
  const P: THREE.BufferGeometry[] = []; const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z); const near = (x: number, z: number) => Math.hypot(x, z - 16) < 22;
  for (const run of FENCES) run.forEach(([x, z], i) => { const nr = near(x, z); P.push(post(0.27, 1.45, x, -0.25, z, nr ? 9 : 6), ball(0.27, x, 1.26, z, undefined, nr ? 9 : 6)); if (i) { const [a, b] = run[i - 1]; P.push(rope(sag(V(a, 0.98, b), V(x, 0.98, z), 0.3, nr ? 7 : 4), 0.095, nr ? 6 : 4)); } });
  return merge(P);
}
const FLAG = [3.6, 1.9] as const, POLE = 2.6;
/** before the deck is built the balloon closes with a cap of cloth wedges, stitches and a brass knob (full-size units, foot on the cut of the model) */
function capGeo(r: number): THREE.BufferGeometry {
  const C = ['#b9d0ee', '#fbeedb', '#f2bfc6', '#d6c5ea', '#fbeedb', '#b9d0ee', '#f2bfc6', '#fbeedb'], P: THREE.BufferGeometry[] = [];
  C.forEach((c, i) => { const g = new THREE.SphereGeometry(r, 5, 6, (i / 8) * Math.PI * 2, Math.PI / 4, 0, Math.PI / 2); g.scale(1, 0.42, 1); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.1 + uv.getX(k) * 0.3, (0.33 + (1 - uv.getY(k)) * 0.28) / 6); P.push(finish(g, c)); const a = (i / 8) * Math.PI * 2; for (let k = 1; k < 7; k++) { const t = (k / 7) * (Math.PI / 2), q = new THREE.BoxGeometry(0.42, 0.07, 0.1); q.rotateY(Math.PI / 2 - a + Math.PI / 2); q.translate(-Math.cos(a) * Math.sin(t) * r * 1.005, Math.cos(t) * r * 0.426, Math.sin(a) * Math.sin(t) * r * 1.005); const w = q.attributes.uv; for (let m = 0; m < w.count; m++) w.setXY(m, 0.5, 0.5 / 6); P.push(finish(q, '#fff6e6')); } });
  P.push(ball(0.55, 0, r * 0.42 + 0.25, 0, undefined, 10)); return merge(P);
}
/** the seats: low domes of eight cloth wedges, all in one mesh */
function seatsGeo(): THREE.BufferGeometry {
  const C = ['#f2bfc6', '#fbeedb', '#b9d0ee', '#fbeedb', '#d6c5ea', '#fbeedb', '#cfe3d2', '#fbeedb'], P: THREE.BufferGeometry[] = [];
  for (const s of SEATS) C.forEach((c, i) => { const g = new THREE.SphereGeometry(SEAT_R, 2, 5, (i / 8) * Math.PI * 2, Math.PI / 4, 0, Math.PI * 0.62); g.scale(1, 0.44, 1); g.translate(s.x, 0.2, s.z); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.1 + uv.getX(k) * 0.3, (0.33 + (1 - uv.getY(k)) * 0.28) / 6); P.push(finish(g, c)); });
  return merge(P);
}
/** mooring ropes from a brass ball ON the cloth to a wooden stake in the ground. Built in full-size units inside My Balloon's group and bent by the same rule as the balloon, so both ends stay where they belong; `radius` = the measured body radius at a height and azimuth */
function moorings(radius: (y: number, az: number) => number): THREE.BufferGeometry {
  const P: THREE.BufferGeometry[] = []; for (const m of MOORINGS) { const y = MY.height * m.y, rb = radius(y, m.az) + 0.12, sx = Math.sin(m.az), cz = Math.cos(m.az), a = new THREE.Vector3(sx * rb, y, cz * rb), b = new THREE.Vector3(sx * m.r, 1.35, cz * m.r); P.push(ball(0.42, a.x, a.y, a.z, undefined, 9), rope(sag(a, b, 0.28, 5), 0.16, 6), post(0.45, 2.1, b.x, -0.4, b.z, 9), ball(0.45, b.x, 1.62, b.z, '#c9a27a', 8)); } return merge(P);
}
/** the flag cloth: a pink swallow-tail sheet, waved in the shader */
function flagGeo(): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(FLAG[0], FLAG[1], 10, 2); g.translate(FLAG[0] / 2, -FLAG[1] / 2, 0); const p = g.attributes.position, uv = g.attributes.uv, n = p.count, t = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const x = p.getX(i) / FLAG[0]; if (x > 0.999 && Math.abs(p.getY(i) + FLAG[1] / 2) < 0.1) p.setX(i, FLAG[0] * 0.8); uv.setXY(i, 0.1 + x * 0.3, (1 + 0.04 + (-p.getY(i) / FLAG[1]) * 0.2) / 6); t.set([1, 0.97, 0.97], i * 3); } g.setAttribute('aTint', new THREE.BufferAttribute(t, 3)); g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n), 1)); g.deleteAttribute('normal'); return g; }

export type UranusWorld = { scene: THREE.Scene; oshi: OshiSet; ready: Promise<void>; tier: QualityTier; stage: number; setStage(n: number): void; update(t: number, dt: number, cam: THREE.Camera, focus: { x: number; z: number }, who: { x: number; z: number }, reduced: boolean, visiting?: string | null): void; info(): Record<string, unknown>; dispose(): void };
export function createWorld(o: { stage: number; tier?: QualityTier }): UranusWorld {
  const tier = o.tier ?? uranusTier(), K = uranusKnobs(tier); PLANET.k.value = URANUS_K; const scene = new THREE.Scene(); scene.background = new THREE.Color('#c9d2f6');
  scene.add(new THREE.HemisphereLight('#ffffff', '#e9dcf0', 1.9), new THREE.AmbientLight('#fff6f2', 0.5)); const sun = new THREE.DirectionalLight('#fff3e6', 1.6); sun.position.set(-3, 6, 6); scene.add(sun); // only the Bati and the animal are lit
  const skyT = texture(B + 'sky.webp', { repeat: THREE.RepeatWrapping }); const sky = skyDome(skyT); sky.rotation.y = 2.28; scene.add(sky); scene.add(groundMesh());
  const tex = texture(B + 'cards.webp', { aniso: 4 }), sway = { value: 0 }; const all = cards(K); const cm = cardMesh(tex, all.length, 'cards', true, sway); scene.add(cm);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(); const vis = (c: Card, st: number) => !((c.kind === 'plinth' && !hasPart(st, 'plinths')) || (c.kind === 'pots' && !hasPart(st, 'pots'))) && !(Math.hypot(c.x, c.z) < MY.body + 1 && c.z > 0);
  const placeCards = (st: number) => { let n = 0; for (const c of all) if (vis(c, st)) { const h = c.w / RECT[c.kind][4]; cm.setMatrixAt(n, M.compose(v.set(c.x, -(c.sink ?? 0.02) * h, c.z), q, sc.set(c.w, h, 1))); setRect(cm, n, c.kind, !!c.flip); n++; } cm.count = n; cm.instanceMatrix.needsUpdate = true; cm.geometry.attributes.iRect.needsUpdate = true; cm.geometry.attributes.iSway.needsUpdate = true; };
  // far sky: cloud banks and rock islets that hang round the planet (they follow the visitor, a little slower: depth)
  const far = cardMesh(tex, K.sky, 'skyCards', false, sway); far.renderOrder = -5; scene.add(far); const FAR = Array.from({ length: K.sky }, (_, i) => { const islet = i % 3 === 0, s = i % 2 ? 1 : -1, u = ((i * 0.618) % 1), az = s * (0.09 + u * (islet ? 0.5 : 0.62)), d = 120 + ((i * 37) % 60), el = islet ? -0.07 + ((i * 0.37) % 1) * 0.3 : -0.2 + ((i * 0.29) % 1) * 0.28; return { kind: (islet ? 'islet' : (['cloudWide', 'cloudFlat', 'cloudTall'] as const)[i % 3]) as CardKind, az, d, el, w: (islet ? 17 : 30) * (0.8 + ((i * 0.71) % 1) * 0.6), drift: ((i % 5) - 2) * 0.12 }; }).sort((a, b) => b.d - a.d);
  FAR.forEach((f, i) => setRect(far, i, f.kind, i % 2 > 0));
  const spots = [...PADS.slice(1).map((p) => ({ x: p.x - 0.6, z: p.z - 0.8, r: 5.2 }))]; const sh = shadowMesh(spots.length + 2 + all.length + SEATS.length); scene.add(sh);
  const bands = texture(B + 'bands.webp', { repeat: THREE.RepeatWrapping }); const code = new THREE.Mesh(fences(), curve(paintMat(bands, { grade: true }), 'ub-code')); code.frustumCulled = false; code.name = 'fences'; scene.add(code); const seats = new THREE.Mesh(seatsGeo(), curve(paintMat(bands, { grade: true }), 'ub-seats')); seats.frustumCulled = false; seats.name = 'seats'; scene.add(seats);
  const wave = { value: 0 }; const flag = new THREE.Mesh(flagGeo(), bendRigid(paintMat(bands, { side: THREE.DoubleSide, head: 'uniform float uWave;\n', uniforms: { uWave: wave }, vert: 'transformed.z += sin(position.x * 2.4 - uWave) * 0.22 * position.x / 3.6; transformed.y += sin(position.x * 1.7 - uWave * 0.8) * 0.1 * position.x / 3.6;' }), 'ub-flag', 0, 3)); flag.frustumCulled = false; flag.name = 'flag'; scene.add(flag); const top = new THREE.Mesh(merge([post(0.17, POLE + 0.3, 0, -0.3, 0, 8), ball(0.34, 0, POLE + 0.2, 0, undefined, 10)]), bendRigid(paintMat(bands), 'ub-pole', 0, 3)); top.frustumCulled = false; top.name = 'pole'; scene.add(top); // the modelled pole is short: a taller top carries the cloth over the flowers
 
  const my = new THREE.Group(); my.name = 'myBalloon'; scene.add(my); let model: Model | null = null; const pole = new THREE.Vector3(); let body: THREE.Mesh | null = null, cap: THREE.Mesh | null = null, moor: THREE.Mesh | null = null, deckFrom = 0, full = 0;
  const oshi = createOshi(K.near, true); scene.add(oshi.group);
  const load = async (w: UranusWorld): Promise<void> => {
      const m = await loadModel(B + 'my.glb', MY.height, 0.35); if (m) { model = m; m.geo.translate(0, 0, 0); const p = m.geo.attributes.position; let top = -1; for (let i = 0; i < p.count; i++) if (p.getY(i) > top) { top = p.getY(i); pole.set(p.getX(i), top, p.getZ(i)); } // the highest point is the flag pole's knob
        const ix = m.geo.index!, cut = MY.height * DECK_Y, lowT: number[] = [], hiT: number[] = []; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); (Math.max(p.getY(a), p.getY(b), p.getY(c)) > cut ? hiT : lowT).push(a, b, c); } m.geo.setIndex([...lowT, ...hiT]); deckFrom = lowT.length; full = ix.count; // the deck is the last part of the index: hidden before its growth stage
        body = new THREE.Mesh(m.geo, bendRigid(paintMat(m.map, { grade: true }), 'ub-my', 7, 3)); body.frustumCulled = false; my.add(body); const radius = (y: number, az: number): number => { let r = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 0.9) { const q = Math.atan2(p.getX(i), p.getZ(i)) - az; if (Math.abs(Math.atan2(Math.sin(q), Math.cos(q))) < 0.2) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); } return r || MY.height * 0.48; }; moor = new THREE.Mesh(moorings(radius), bendRigid(paintMat(bands, { grade: true }), 'ub-moor', 7, 3)); moor.frustumCulled = false; my.add(moor); const band: number[] = []; for (let i = 0; i < p.count; i++) if (p.getY(i) < cut && p.getY(i) > cut - MY.height * 0.03) band.push(Math.hypot(p.getX(i), p.getZ(i))); band.sort((x, y) => x - y); cap = new THREE.Mesh(capGeo((band[Math.floor(band.length * 0.6)] ?? 4.5) * 1.01), bendRigid(paintMat(bands), 'ub-cap', 0, 3)); cap.position.y = cut - MY.height * 0.022; cap.frustumCulled = false; my.add(cap); w.setStage(w.stage); }
      await oshi.ready;
  };
  const w: UranusWorld = {
    scene, oshi, tier, stage: o.stage, ready: Promise.resolve(),
    setStage(n) {
      w.stage = Math.max(0, Math.min(8, Math.round(n))); const s = GROWTH_SCALE[w.stage]; my.scale.setScalar(s); if (body) { const deck = hasPart(w.stage, 'deck'); body.geometry.setDrawRange(0, deck ? full : deckFrom); if (cap) cap.visible = !deck; if (moor) moor.visible = hasPart(w.stage, 'ropes'); }
       flag.visible = hasPart(w.stage, 'flag') && !!body; flag.position.copy(pole).multiplyScalar(s).add(v.set(0.12, POLE - 0.3, 0)); top.visible = flag.visible; top.position.copy(pole).multiplyScalar(s); placeCards(w.stage);
      let k = 0; const put = (x: number, z: number, r: number, rz = r) => sh.setMatrixAt(k++, M.compose(v.set(x, 0.05, z), q, sc.set(r, 1, rz))); put(0, 0.5, 10.4 * s); for (const c of all) if (vis(c, w.stage) && !c.kind.startsWith('cloud')) put(c.x, c.z + 0.1, c.w * 0.56, c.w * 0.3); for (const q of SEATS) put(q.x, q.z + 0.1, SEAT_R * 1.35, SEAT_R * 1.1); base = k; sh.count = k; sh.instanceMatrix.needsUpdate = true;
    },
    update(t, dt, cam, f, who, reduced, visiting = null) {
      PLANET.focus.value.set(f.x, f.z); sky.position.copy(cam.position); sway.value = reduced ? 0 : t * 1.5; wave.value = reduced ? 0 : t * 4; oshi.update(t, dt, who, f, cam as THREE.PerspectiveCamera, URANUS_K, reduced, visiting);
      FAR.forEach((c, i) => { const az = c.az - f.x * 0.0016 + (reduced ? 0 : Math.sin(t * 0.02 + i) * 0.03) + (reduced ? 0 : c.drift * 0.002 * t % 0.2), h = c.w / RECT[c.kind][4]; far.setMatrixAt(i, M.compose(v.set(cam.position.x + Math.sin(az) * c.d, cam.position.y + c.el * c.d - h * 0.5 + f.z * 0.05, cam.position.z - Math.cos(az) * c.d), q, sc.set(c.w, h, 1))); }); far.instanceMatrix.needsUpdate = true;
      let k = base; for (const s of OSHI_SITES) { const a = oshi.at(s.id); if (!a) continue; const r = 1.2 + 4.2 * a.down; sh.setMatrixAt(k++, M.compose(v.set(a.x, 0.06, a.z), q, sc.set(r, 1, r))); } sh.count = k; sh.instanceMatrix.needsUpdate = true;
    },
    info: () => ({ my: model ? Math.round(model.tris) : 0, oshi: oshi.tris(), cards: cm.count, stage: w.stage, tier }),
    dispose() { oshi.dispose(); scene.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose?.(); const mt = m.material as THREE.Material | undefined; mt?.dispose?.(); }); for (const t of [tex, skyT, bands]) t.dispose(); },
  };
  let base = 0; w.setStage(o.stage); w.ready = load(w); return w;
}
/** the deck starts at this fraction of My Balloon's height (measured on the turntable) */
const DECK_Y = 0.675;
