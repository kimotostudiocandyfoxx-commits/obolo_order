import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLANET, curve, bendRigid, planetDrop } from '@/components/uranusBalloon/kit';
import { kFor } from '@/lib/planet/sphereGround';
import type { QualityTier } from '@/lib/perf/qualityTier';
import { ALL_SITES, MARS_GENRES, OSHI_SITES, RIDER_H, THEATRE, THEATRE_SCALE, hasPiece, type OshiBase, type Site } from '@/lib/marsplay/config';
import { groundHeight, pathDist } from '@/lib/marsplay/ground';
import { bulbs, cards, rng, strings, type Card, type P3 } from '@/lib/marsplay/layout';
import type { Floating } from '@/lib/marsplay/around';
import { TENT, type MarsTheme } from '@/lib/marsplay/theme';
import { marsKnobs, marsTier } from '@/lib/marsplay/tier';
import { aspect, building, cardSet, freeTextures, loadModel, tex, tintedSet } from './mats';

/**
 * The world of My Mars after the goal paintings: My Theatre in the middle of a small round desert planet, the 8 oshi theatres in an oval round it, lantern strings, blossoms, popcorn carts, mesas behind the curve. Code only places and bends; sky, paving, colours, extra dressing and
 * ornaments come from the theme (lib/marsplay/theme.ts).
 */
export const MARS_K = kFor(RIDER_H, (() => { const v = typeof window === 'undefined' ? NaN : Number(new URLSearchParams(window.location.search).get('k') ?? NaN); return Number.isFinite(v) ? v : 0.45; })()); // ?k= for QA
/** world size of the models' longest side (they are 1 long) */
const SIZE: Record<OshiBase, number> = { pavilion: 6.8, wagon: 6.8, awning: 7.3, tipi: 6.9 };
const SKIP: Record<OshiBase, readonly [number, number]> = { pavilion: [0.15, 0.5], wagon: [0.28, 0.58], awning: [0.43, 0.43], tipi: [0.16, 0.44] };
const HALF = 76;
/** the painted panorama. The high riding camera sees the sky only between about -27 and -10 degrees, the close cameras see up to +25: `uHi` (the elevation of the picture's upper edge) follows the camera, so the whole painting always shows */
function sky(t: MarsTheme, hi: { value: number }): THREE.Mesh {
  const g = new THREE.SphereGeometry(700, 64, 60), p = g.attributes.position, el = new Float32Array(p.count); for (let i = 0; i < p.count; i++) el[i] = (Math.asin(Math.max(-1, Math.min(1, p.getY(i) / 700))) * 180) / Math.PI; g.setAttribute('aEl', new THREE.BufferAttribute(el, 1)); const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setX(i, uv.getX(i) * t.sky.turns);
  const map = tex(t.sky.url); map.wrapS = THREE.MirroredRepeatWrapping; const mat = new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false }); mat.onBeforeCompile = (sh) => { sh.uniforms.uHi = hi; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEl;\nuniform float uHi;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2(vMapUv.x, clamp((aEl - ${t.sky.lo.toFixed(1)}) / (uHi - ${t.sky.lo.toFixed(1)}), 0.004, 0.996));`); };
  const m = new THREE.Mesh(g, mat); m.name = 'sky'; m.renderOrder = -10; m.frustumCulled = false; m.rotation.y = t.sky.yaw; return m;
}
/** R = signed distance to the paths (0.5 = the edge, +-4 units), G = the soft shade under the theatres */
function mask(): THREE.DataTexture {
  const N = 384, d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ((i + 0.5) / N * 2 - 1) * HALF, z = ((j + 0.5) / N * 2 - 1) * HALF; const far = Math.abs(x) > 24 || z < -38 || z > 54; const p = far ? 4 : pathDist(x, z); let s = Math.max(0, 1 - Math.max(0, Math.hypot(x, z - 0.4) - 5.2) / 2.2); for (const o of OSHI_SITES) s = Math.max(s, 1 - Math.max(0, Math.hypot(x - o.cx, z - o.cz - 0.2) - 2.5) / 1.5); const k = (j * N + i) * 4; d[k] = Math.max(0, Math.min(255, (0.5 + p / 8) * 255)); d[k + 1] = Math.max(0, s) * 255; d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function ground(t: MarsTheme): THREE.Mesh {
  const n = 52, g = new THREE.PlaneGeometry(HALF * 2, HALF * 2, n, n); g.rotateX(-Math.PI / 2); g.deleteAttribute('normal'); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i)));
  const v3 = (a: readonly number[]) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`; const U = { uS: { value: tex(t.sand, { wrap: THREE.RepeatWrapping, aniso: 8 }) }, uP: { value: t.paving ? tex(t.paving, { wrap: THREE.RepeatWrapping, aniso: 8 }) : null }, uM: { value: mask() } }; const m = new THREE.MeshBasicMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;\nvarying float vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz; vD = length(position.xz - uFocus);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uS, uP, uM;\nvarying vec2 vW;\nvarying float vD;').replace('#include <map_fragment>', `
      vec2 k = texture2D(uM, vW / ${(HALF * 2).toFixed(1)} + 0.5).rg; vec3 a = texture2D(uS, vW / 9.0).rgb, b = texture2D(uS, vW.yx / 31.0 + 0.37).rgb; float f = dot(a, vec3(0.333)), br = dot(b, vec3(0.333));
      vec3 sand = mix(a, vec3(f), 0.12) * ${v3(t.sandTint)} * mix(vec3(0.97, 0.9, 0.93), vec3(1.05, 1.0, 0.98), smoothstep(0.55, 0.78, br));
      float d = (k.r - 0.5) * 8.0 + (f - 0.66) * 2.2 + sin(vW.x * 1.1 + vW.y * 0.9) * 0.22 + sin(vW.y * 0.63 - vW.x * 0.4 + 1.0) * 0.3; float path = smoothstep(0.14, -0.14, d); vec3 pave = ${t.paving ? 'texture2D(uP, vW / 7.0).rgb' : 'mix(vec3(0.97, 0.86, 0.76), vec3(1.0, 0.93, 0.85), smoothstep(0.5, 0.8, f)) * mix(vec3(1.0), a * 1.25, 0.45)'} * ${v3(t.pathTint)};
      vec3 c = mix(sand * (1.0 - 0.13 * smoothstep(0.9, 0.0, abs(d)) * (1.0 - path)), pave, path * 0.94); c *= mix(vec3(1.0), ${v3(t.shade)}, smoothstep(0.0, 1.0, k.g) * 0.5);
      c = mix(c, ${v3(t.limb)}, smoothstep(24.0, 58.0, vD) * 0.55); diffuseColor.rgb = c;`);
  }; const o = new THREE.Mesh(g, curve(m, 'mars-ground' + t.id)); o.name = 'ground'; o.frustumCulled = false; return o;
}
function ropes(list: readonly P3[][]): THREE.BufferGeometry { const g = mergeGeometries(list.map((s) => { const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s.map((p) => new THREE.Vector3(...p))), s.length - 1, 0.032, 4, false); t.deleteAttribute('normal'); t.deleteAttribute('uv'); return t; }), false)!; return g; }
function shadows(cap: number): THREE.InstancedMesh {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(168,92,112,0.5)'); r.addColorStop(0.55, 'rgba(168,92,112,0.26)'); r.addColorStop(1, 'rgba(168,92,112,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const q = new THREE.PlaneGeometry(2, 2); q.rotateX(-Math.PI / 2); const im = new THREE.InstancedMesh(q, curve(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'mars-shadow'), cap); im.name = 'shadows'; im.frustumCulled = false; im.renderOrder = 1; return im;
}
function flagGeo(): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(2.5, 1.15, 10, 2); g.translate(1.25, 0, 0); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 2.5; p.setY(i, p.getY(i) * (1 - u * 0.45)); uv.setXY(i, 0.02 + u * 0.12, uv.getY(i)); } return g; }

export type MarsWorld = { scene: THREE.Scene; tier: QualityTier; stage: number; ready: Promise<void>; setStage(n: number): void; setFloating(f: readonly Floating[]): void; films(): THREE.Object3D[]; /** where a flat-world point appears on the screen (0..1 from the top left, z < 1 = in front) once the planet is bent */ onScreen(p: THREE.Vector3, camera: THREE.Camera): { x: number; y: number; z: number }; /** the theatre whose body the ray meets (tapping the tent is going there) */ siteAtRay(ray: THREE.Ray, focus: { x: number; z: number }): Site | null; update(t: number, camera: THREE.Camera, reduced: boolean, focus: { x: number; z: number }): void; info(): Record<string, unknown>; dispose(): void };
export function createWorld(o: { stage: number; tier?: QualityTier; theme?: MarsTheme }): MarsWorld {
  const tier = o.tier ?? marsTier(), K = marsKnobs(tier), T = o.theme ?? TENT; PLANET.k.value = MARS_K; const scene = new THREE.Scene(); scene.background = new THREE.Color(T.back);
  scene.add(new THREE.HemisphereLight('#ffffff', '#f6dcd8', 1.8), new THREE.AmbientLight('#fff2ee', 0.6)); const sun = new THREE.DirectionalLight('#fff0e0', 1.5); sun.position.set(-3, 6, 6); scene.add(sun); // only the Bati and the animal are lit
  const skyHi = { value: -6 }; const dome = sky(T, skyHi); scene.add(dome, ground(T)); const sway = { value: 0 }, wave = { value: 0 }; const set = cardSet(620, 'cards', sway); scene.add(set.mesh); const sh = shadows(420); scene.add(sh); const ropeMat = curve(new THREE.MeshBasicMaterial({ color: T.rope }), 'mars-rope'); const rope = new THREE.Mesh(new THREE.BufferGeometry(), ropeMat); rope.name = 'ropes'; rope.frustumCulled = false; scene.add(rope);
  const my = new THREE.Group(); my.name = 'myTheatre'; const first = new THREE.Group(); first.name = 'firstTent'; scene.add(my, first); const made: string[] = [], look = new THREE.Vector3();
  const fm = new THREE.MeshBasicMaterial({ map: tex('/mars/cloth.webp', { wrap: THREE.RepeatWrapping }), side: THREE.DoubleSide }); fm.onBeforeCompile = (s) => { s.uniforms.uWave = wave; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWave;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat u = position.x / 2.5; transformed.z += sin(u * 5.5 - uWave) * 0.26 * u; transformed.y += sin(u * 4.0 - uWave * 0.8) * 0.12 * u;'); };
  const flag = new THREE.Mesh(flagGeo(), bendRigid(fm, 'mars-flag', 0, 3)); flag.name = 'flag'; flag.frustumCulled = false; scene.add(flag);
  // petals
  const pg = new THREE.BufferGeometry(), pp = new Float32Array(K.petals * 3), r = rng(3), seed = Array.from({ length: K.petals }, () => [r(), r(), r(), r()]); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); const pc = document.createElement('canvas'); pc.width = pc.height = 48; { const g = pc.getContext('2d')!; g.translate(24, 24); g.rotate(0.8); g.fillStyle = '#f6a9bf'; g.beginPath(); g.moveTo(0, -19); g.bezierCurveTo(18, -12, 14, 14, 0, 19); g.bezierCurveTo(-14, 14, -18, -12, 0, -19); g.fill(); g.fillStyle = '#fccfdb'; g.beginPath(); g.ellipse(-4, -1, 5, 12, 0, 0, 7); g.fill(); }
  const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; const petals = new THREE.Points(pg, curve(new THREE.PointsMaterial({ map: pt, size: 0.34, alphaTest: 0.5 }), 'mars-petal')); petals.name = 'petals'; petals.frustumCulled = false; scene.add(petals);
  // floating films of the last 88 hours: a painted frame with the film's still, every second one with a reel
  const frames = cardSet(K.films * 2, 'films', { value: 0 }, false); frames.mesh.count = 0; scene.add(frames.mesh); const pics = new Map<string, THREE.Mesh>(), picMat = new Map<string, THREE.MeshBasicMaterial>(), picGeo = new THREE.PlaneGeometry(1, 1);
  const w: MarsWorld = {
    scene, tier, stage: o.stage, ready: Promise.resolve(),
    setStage(n) {
      w.stage = Math.max(0, Math.min(8, Math.round(n))); const s = THEATRE_SCALE[w.stage]; my.visible = hasPiece(w.stage, 'theatre'); my.scale.setScalar(Math.max(s, 0.01)); first.visible = hasPiece(w.stage, 'pavilion'); flag.visible = my.visible; flag.scale.setScalar(Math.max(s, 0.01)); flag.position.set(0.18 * s, THEATRE.width * 0.675 * s, 0);
      const str = strings(w.stage); rope.geometry.dispose(); rope.geometry = ropes(str); const list: Card[] = [...cards(w.stage, K.scatter), ...T.dressing]; let k = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion(); for (const c of list) { if (c.n === 'mesa' || k >= 420) continue; const wd = c.h * aspect(c.n) * (/^tree/.test(c.n) ? 0.36 : 0.52); sh.setMatrixAt(k++, M.compose(new THREE.Vector3(c.x, groundHeight(c.x, c.z) + 0.05, c.z + 0.05), q, new THREE.Vector3(wd, 1, wd * 0.5))); } sh.count = k; sh.instanceMatrix.needsUpdate = true;
      for (const b of bulbs(str)) list.push({ n: 'lantern', x: b[0], y: b[1] - 0.6, z: b[2] + 0.03, h: 0.64 }); set.set(list, groundHeight);
    },
    setFloating(fl) {
      const list: (Card & { tilt?: number })[] = [], seen = new Set<string>(); const f0 = PLANET.focus.value; fl.slice(0, K.films).forEach((f, i) => { if (f.z > f0.y - 9) return; /* only in front, never between the camera and the visitor */ const h = 1.35; list.push({ n: 'frame', x: f.x, y: f.y, z: f.z, h, tilt: f.tilt }); if (i % 2 === 0) list.push({ n: 'reel', x: f.x + 1.25, y: f.y + 0.55, z: f.z + 0.1, h: 0.8, tilt: f.tilt });
        let p = pics.get(f.film.id); if (!p) { let m = picMat.get(f.film.poster); if (!m) { m = curve(new THREE.MeshBasicMaterial({ map: tex(f.film.poster), color: '#ffffff' }), 'mars-pic'); picMat.set(f.film.poster, m); } p = new THREE.Mesh(picGeo, m); p.frustumCulled = false; p.name = 'film'; p.userData.film = f.film; pics.set(f.film.id, p); scene.add(p); } seen.add(f.film.id); p.scale.set(h * aspect('frame') * 0.9, h * 0.72, 1); p.rotation.z = f.tilt; p.position.set(f.x - Math.sin(f.tilt) * h * 0.5, f.y + Math.cos(f.tilt) * h * 0.5, f.z + 0.05); }); frames.set(list, () => 0); for (const [id, p] of pics) p.visible = seen.has(id) && !!((p.material as THREE.MeshBasicMaterial).map?.image as HTMLImageElement | undefined)?.complete;
    },
    onScreen(p, camera) { const f = PLANET.focus.value, q = new THREE.Vector3(p.x, p.y + planetDrop(p.x - f.x, p.z - f.y), p.z).project(camera); return { x: q.x * 0.5 + 0.5, y: 0.5 - q.y * 0.5, z: q.z }; },
    siteAtRay(ray, f) { let best: Site | null = null, bd = Infinity; const c = new THREE.Vector3(), hit = new THREE.Vector3(); for (const s of ALL_SITES) { const r = s.kind === 'my' ? 4.2 : 2.5; c.set(s.cx, planetDrop(s.cx - f.x, s.cz - f.z) + r * 0.95, s.cz); if (ray.intersectSphere(new THREE.Sphere(c, r), hit)) { const d = hit.distanceTo(ray.origin); if (d < bd) { bd = d; best = s; } } } return best; },
    films: () => [...pics.values()].filter((p) => p.visible),
    update(t, camera, reduced, f) {
      PLANET.focus.value.set(f.x, f.z); dome.position.copy(camera.position); { const c = camera as THREE.PerspectiveCamera, top = (Math.asin(Math.max(-1, Math.min(1, camera.getWorldDirection(look).y))) * 180) / Math.PI + c.fov / 2; skyHi.value = Math.max(-12, top + 4); } sway.value = reduced ? 0 : t * 1.5; wave.value = reduced ? 0 : t * 4; const v = reduced ? 0.25 : 1, H = 11; const wrap = (a: number, c: number, s: number) => c + ((((a - c + s / 2) % s) + s) % s) - s / 2;
      for (let i = 0; i < K.petals; i++) { const s = seed[i]; pp[i * 3] = wrap(s[0] * 44 + t * 0.5 * v + Math.sin(t * 0.7 * v + i) * 0.8, f.x, 44); pp[i * 3 + 1] = H - ((s[1] * H + t * (0.35 + s[3] * 0.4) * v) % H); pp[i * 3 + 2] = wrap(s[2] * 52 + Math.cos(t * 0.5 * v + i) * 0.6, f.z - 10, 52); } pg.attributes.position.needsUpdate = true;
    },
    info: () => ({ models: made.join(','), cards: set.mesh.count, stage: w.stage, tier, theme: T.id }),
    dispose() { scene.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose?.(); const mt = m.material as THREE.MeshBasicMaterial | undefined; mt?.map?.dispose(); mt?.dispose?.(); }); picGeo.dispose(); freeTextures(); pt.dispose(); },
  };
  const load = async () => {
    await Promise.all([
      loadModel('theatre').then((m) => { if (!m) return; const x = new THREE.Mesh(m.geo, building(m.map, 'theatre', 5, 3, undefined, [6, 9])); x.scale.setScalar(THEATRE.width); x.frustumCulled = false; x.name = 'theatre'; my.add(x); made.push('theatre'); }),
      ...(['pavilion', 'wagon', 'awning', 'tipi'] as const).map((b) => loadModel(b).then((m) => { if (!m) return; const at = OSHI_SITES.filter((s) => s.base === b).map((s) => ({ x: s.cx, y: 0, z: s.cz, yaw: -s.cx * 0.022, s: SIZE[b], tint: MARS_GENRES.find((g) => g.id === s.genre)!.hex })); scene.add(tintedSet(m, at, b, SKIP[b])); made.push(b); if (b === 'pavilion') { const x = new THREE.Mesh(m.geo, building(m.map, 'first', 3, 2)); x.scale.setScalar(6); x.frustumCulled = false; first.add(x); } })),
      ...T.ornaments.map((q) => loadModel(q.model).then((m) => { if (!m) return; const x = new THREE.Mesh(m.geo, building(m.map, 'orn', 0, 3)); x.scale.setScalar(q.h); x.position.set(q.x, q.y, q.z); x.rotation.y = q.yaw ?? 0; x.frustumCulled = false; my.add(x); made.push(q.model); })),
    ]);
  };
  w.setStage(o.stage); w.ready = load(); return w;
}
