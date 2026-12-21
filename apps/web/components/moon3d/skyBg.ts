import * as THREE from 'three';
import type { DomeBg } from './domeBg';
import { PLANET_SLOTS } from '@/lib/bluena/planetView';
import { SKY, skyDown, skyGo, skyInit, skyMove, skyStep, skyTapSide, skyUp, skyVisible, type SkyState } from '@/lib/bluena/skySlide';
import type { Painter, SkyKind } from './skyTex';
import { SKY_DIST, SKY_FOV, skyEntrance, skyLayout, skyZoneHit, type SkyPos, skyLookFrom, skySrcFrom, skyDiscUrl, SKY_VARIANTS } from '@/lib/bluena/skyLook';

/**
 * The seated space's SKY (prototype, `?sky=1`; owner 2026-12-21): layered, drawn first behind the thumbnail rows, all in sky space with its own camera (the plaza camera plays no part):
 *   far nebula + starfield (slowest) -> a LARGE real 3D planet in the upper part (one sphere, a cloud shell on Earth, a soft atmosphere rim, slow spin, day / night shading)
 *   -> optionally the Moon ground at the bottom (`?ground=1`; fixed, the user sits on the Moon). Without it the bottom is deep space with a dark vignette.
 * A horizontal swipe in the sky area slides the planets sideways (the layers move at different speeds); lib/bluena/skySlide.ts is the pure state.
 * Owner exception: glow is allowed in this scene only (the atmosphere rim and the planet halo are soft and additive); everything else stays flat.
 * Cost: bg 1 draw (2 tris), stars 1 (Points, ~260), halo 1-2 (2 tris), sphere 1-2 (~3.7k tris each), cloud 1 (3.7k), ground 1 (2 tris) => 6-9 draws, < 15k tris, 3 textures (1024 x 512, 1536 x 768 on tablets; the limit is 2K).
 */
export type SkyBg = DomeBg & {
  setPlanet: (id: string) => void; setView: (w: number, h: number, pr?: number) => void;
  /** canvas-local pointer; returns true when the sky area owns this press (so the thumbnail browser must not get it) */
  pointer: (type: 'down' | 'move' | 'up', x: number, y: number, t: number) => boolean;
  state: () => SkyState; ready: () => boolean;
};
const PL_IDS = PLANET_SLOTS.map((p) => p.id), RELEASED = PLANET_SLOTS.map((p) => p.released);
const FOV = SKY_FOV, DIST = SKY_DIST, TAN = Math.tan((FOV * Math.PI) / 360);
/** what each released planet shows in the sky; the Moon view shows the MOON itself (a painterly moon, planet-jump colours), never the Earth */
const LOOK: Record<string, { kind: SkyKind; cloud: boolean; halo: [number, number, number]; haloK: number; rim: [number, number, number]; spec: number; night: number; tilt: number }> = {
  moon: { kind: 'moon', cloud: false, halo: [0.78, 0.74, 0.96], haloK: 0.5, rim: [0.84, 0.8, 0.98], spec: 0, night: 0.06, tilt: 0.1 },
  jupiter: { kind: 'jupiter', cloud: false, halo: [1.0, 0.72, 0.45], haloK: 0.55, rim: [1.0, 0.78, 0.55], spec: 0, night: 0.08, tilt: 0.05 },
  mercury: { kind: 'mercury', cloud: false, halo: [0.4, 0.68, 1.0], haloK: 0.5, rim: [0.5, 0.78, 1.0], spec: 0, night: 0.05, tilt: 0.0 },
};
const LOCK_LOOK = { kind: 'mercury' as SkyKind, cloud: false, halo: [0.4, 0.45, 0.8] as [number, number, number], haloK: 0.12, rim: [0.45, 0.5, 0.9] as [number, number, number], spec: 0, night: 0.5, tilt: 0 };
const LOCK_TEX = { map: null as unknown as THREE.Texture, cloud: null, ok: true, clOk: true, at: 0 };
/** The planet's place comes ONLY from uPos / uScl (one uniform scale): never from modelMatrix, because the dome group above scales itself non-uniformly while it rises (y 0.04 -> 1), which squashed the planet into an oval */
const VS_SKY = 'uniform mat4 uProj; uniform vec3 uPos; uniform float uScl; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normal; vec4 w = vec4(position * uScl + uPos, 1.0); vV = normalize(-w.xyz); gl_Position = uProj * w; }';
/** where the baked sky textures live */
const SKY_BAKED = '/lab/moon/sky/';
const FS_COMMON = 'uniform float uOpacity; uniform vec3 uLight;';

/** ?skystyle=1 watercolour | 2 Van Gogh | 3 visible brush (gouache) | 4 chalk pastel */
const SEARCH = typeof window === 'undefined' ? '' : window.location.search;
const { style: STYLE, variant: VARIANT } = skyLookFrom(SEARCH), VAR = SKY_VARIANTS[VARIANT], SRC = skySrcFrom(SEARCH);
export function createSkyBg(o: { pos?: SkyPos; reduced: boolean; light: boolean; ground: boolean; onPick: (id: string) => void; onLocked: () => void; startId?: string }): SkyBg {
  const group = new THREE.Group(); group.name = 'sky'; group.visible = false;
  let nowT = 0, W = 390, H = 844, PR = 1, progress = 0, spin = 0, lastT = -1, st: SkyState = skyInit(Math.max(0, PL_IDS.indexOf(o.startId ?? 'moon')));
  const proj = new THREE.Matrix4();
  const L = new THREE.Vector3(-0.42, 0.64, 0.64).normalize();
  const U = { uProj: { value: proj }, uOpacity: { value: 0 }, uLight: { value: L } };
  const mk = (extra: Record<string, THREE.IUniform>, vs: string, fs: string, blending: THREE.Blending = THREE.NormalBlending) => new THREE.ShaderMaterial({ uniforms: { ...U, ...extra }, vertexShader: vs, fragmentShader: fs, transparent: true, depthTest: false, depthWrite: false, blending, side: THREE.FrontSide });
  const ro = <T extends THREE.Object3D>(m: T, n: number): T => { m.renderOrder = n; m.frustumCulled = false; return m; };
  const NDC_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const quadG = new THREE.PlaneGeometry(2, 2);

  // 1. far layer: a deep gradient with faint nebula blots (painted once, flat), slowest parallax; the bottom goes dark (the vignette that stands in for the ground)
  const nebCv = document.createElement('canvas'); nebCv.width = 256; nebCv.height = 512;
  { const g = nebCv.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 256, 512); let s = 4242; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const blobs: [number, number, number, string][] = [[60, 90, 150, 'rgba(70,50,150,0.55)'], [200, 230, 170, 'rgba(30,70,130,0.45)'], [90, 360, 160, 'rgba(90,40,120,0.4)'], [210, 470, 120, 'rgba(40,40,110,0.4)']];
    for (const [x, y, rad, c] of blobs) { const gr = g.createRadialGradient(x + (r() - 0.5) * 20, y, 4, x, y, rad); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 512); } }
  const nebTex = new THREE.CanvasTexture(nebCv); nebTex.colorSpace = THREE.SRGBColorSpace; nebTex.wrapS = THREE.RepeatWrapping; nebTex.minFilter = THREE.LinearFilter; nebTex.generateMipmaps = false;
  const bgMat = mk({ uNeb: { value: nebTex }, uShift: { value: 0 }, uDark: { value: o.ground ? 0.55 : 1.0 } }, NDC_VS,
    'varying vec2 vUv; uniform sampler2D uNeb; uniform float uShift; uniform float uDark; ' + FS_COMMON + ' void main(){ vec2 q = vec2(vUv.x * 0.7 + uShift, 1.0 - vUv.y); vec3 neb = texture2D(uNeb, q).rgb;' +
    ' vec3 top = vec3(0.020, 0.022, 0.085), mid = vec3(0.012, 0.012, 0.050), bot = vec3(0.004, 0.004, 0.016); float y = vUv.y;' +
    ' vec3 c = mix(bot, mid, smoothstep(0.0, 0.34, y)); c = mix(c, top, smoothstep(0.45, 1.0, y)); c += neb * 0.55 * smoothstep(0.12, 0.7, y);' +
    ' float vig = smoothstep(1.25, 0.35, length((vUv - 0.5) * vec2(1.0, 1.15))); c *= mix(0.55, 1.0, vig); c = mix(c, bot * 0.8, uDark * smoothstep(0.30, 0.0, y) * 0.8);' +
    ' gl_FragColor = vec4(c, uOpacity);\n#include <colorspace_fragment>\n}');
  const bg = ro(new THREE.Mesh(quadG, bgMat), 5);

  // 2. stars: ~260 soft points on 3 depths, wrapping horizontally (parallax 0.1 .. 0.32 of the planet's slide)
  const NS = o.light ? 150 : 260, sp = new Float32Array(NS * 2), sz = new Float32Array(NS), spar = new Float32Array(NS), sph = new Float32Array(NS), scol = new Float32Array(NS * 3);
  { let s = 777; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < NS; i++) { const d = r(); sp[i * 2] = r() * 2 - 1; sp[i * 2 + 1] = r() * 2 - 1; spar[i] = 0.1 + d * 0.22; sz[i] = 0.7 + d * d * 2.6 + (r() < 0.04 ? 1.6 : 0); sph[i] = r() * 6.28; const w = r(); scol[i * 3] = 0.82 + w * 0.18; scol[i * 3 + 1] = 0.86 + w * 0.1; scol[i * 3 + 2] = 1; } }
  const starG = new THREE.BufferGeometry();
  starG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3)); starG.setAttribute('aP', new THREE.BufferAttribute(sp, 2)); starG.setAttribute('aS', new THREE.BufferAttribute(sz, 1)); starG.setAttribute('aD', new THREE.BufferAttribute(spar, 1)); starG.setAttribute('aT', new THREE.BufferAttribute(sph, 1)); starG.setAttribute('aC', new THREE.BufferAttribute(scol, 3));
  const starMat = mk({ uShift: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1 } }, 'attribute vec2 aP; attribute float aS; attribute float aD; attribute float aT; attribute vec3 aC; uniform float uShift; uniform float uTime; uniform float uPx; varying vec3 vC; varying float vA;' +
    ' void main(){ float x = mod(aP.x - uShift * aD * 2.0 + 1.0, 2.0) - 1.0; vA = 0.55 + 0.45 * sin(uTime * (0.3 + aD) + aT); vC = aC; gl_Position = vec4(x, aP.y, 0.0, 1.0); gl_PointSize = aS * uPx; }',
    'varying vec3 vC; varying float vA; ' + FS_COMMON + ' void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d); gl_FragColor = vec4(vC, a * vA * uOpacity);\n#include <colorspace_fragment>\n}', THREE.AdditiveBlending);
  const stars = ro(new THREE.Points(starG, starMat), 5.1);

  // 3. planets: two pooled slots (the slide shows two at most); each = halo quad + sphere (+ cloud shell for Earth)
  const segs = o.light ? [40, 28] : [64, 40];
  const sphG = new THREE.SphereGeometry(1, segs[0], segs[1]);
  const haloG = new THREE.PlaneGeometry(1, 1);
  const flat = new THREE.DataTexture(new Uint8Array([60, 60, 80, 255]), 1, 1); flat.colorSpace = THREE.SRGBColorSpace; flat.needsUpdate = true;
  const lockFlat = new THREE.DataTexture(new Uint8Array([34, 36, 62, 255]), 1, 1); lockFlat.colorSpace = THREE.SRGBColorSpace; lockFlat.needsUpdate = true; // a locked planet: a dark silhouette, not shown as a surface yet
  // the brush overlay: baked (public/lab/moon/sky/brush.png, scripts/moonassets/bake-sky-textures.mjs); a neutral 1 px stand-in until it is in, the code-made one (skyTex.brushData) only if the file fails
  const brushTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat); brushTex.wrapS = brushTex.wrapT = THREE.RepeatWrapping; brushTex.minFilter = brushTex.magFilter = THREE.LinearFilter; brushTex.generateMipmaps = false; brushTex.needsUpdate = true;
  const brushU: THREE.IUniform<THREE.Texture> = { value: brushTex }; // shared by the three planet materials; swapped for the baked texture when it arrives
  const brushSet = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true; brushU.value = t; };
  if (typeof window !== 'undefined') new THREE.TextureLoader().load(SKY_BAKED + 'brush.png', brushSet, undefined, () => { void import('./skyTex').then((m) => brushSet(new THREE.DataTexture(m.brushData(128) as Uint8Array<ArrayBuffer>, 128, 128, THREE.RGBAFormat))); });
  const imgTex: Record<string, THREE.Texture | null> = {};
  if (SRC !== 'proc' && typeof window !== 'undefined') for (const id of ['moon', 'jupiter', 'mercury']) { imgTex[id] = null; new THREE.TextureLoader().load(skyDiscUrl(id), (t) => { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; imgTex[id] = t; }, undefined, () => undefined); }
  const flatC = new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1); flatC.needsUpdate = true;
  const tex: Record<string, { map: THREE.Texture; cloud: THREE.Texture | null; ok: boolean; clOk: boolean; at: number }> = {};
  const big = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) >= 600 && !o.light;
  // the planet surfaces are BAKED files (scripts/moonassets/bake-sky-textures.mjs, the S1 watercolour painter run offline): the start planet loads at once, the neighbours when the browser is idle.
  // The code painter (skyTex.ts, loaded only on a failure) is the fallback when a file does not load.
  const painters: { p: Painter; id: string }[] = [];
  const mkTex = (img: unknown) => { const t = new THREE.Texture(img as HTMLImageElement); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const setMap = (id: string, t: THREE.Texture) => { const e = tex[id]; if (e && !e.ok) { e.map = t; e.ok = true; e.at = nowT; } };
  const queuePaint = (id: string) => {
    const look = LOOK[id]; if (!look || tex[id]) return;
    tex[id] = { map: flat, cloud: null, ok: false, clOk: true, at: 0 };
    const w = big ? 1536 : 1024;
    new THREE.TextureLoader().load(`${SKY_BAKED}${id}-${w}.webp`, (t) => { const m = mkTex(t.image); t.dispose(); setMap(id, m); }, undefined, () => {
      void import('./skyTex').then((m) => { painters.push({ p: m.newPainter(look.kind, w, w / 2), id }); kick(); });
    });
  };
  let paintTimer = 0;
  let pumpEnd = 0;
  const pump = () => {
    paintTimer = 0; const cur = painters[0]; if (!cur) return;
    const t0 = performance.now(), budget = pumpEnd ? Math.min(40, Math.max(7, (t0 - pumpEnd) * 0.3)) : 7;
    void import('./skyTex').then((m) => {
      const fin = m.paintSlice(cur.p, budget); pumpEnd = performance.now();
      if (fin) { const t = new THREE.DataTexture(cur.p.data as Uint8Array<ArrayBuffer>, cur.p.w, cur.p.h, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; setMap(cur.id, t); painters.shift(); }
      if (painters.length) paintTimer = window.setTimeout(pump, 0);
    });
  };
  const kick = () => { if (!paintTimer && painters.length) paintTimer = window.setTimeout(pump, 0); };
  queuePaint(o.startId && LOOK[o.startId] ? o.startId : 'moon');
  if (typeof window !== 'undefined') { const rest = () => { for (const id of ['moon', 'jupiter', 'mercury']) queuePaint(id); }; const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback; if (ric) ric(rest, { timeout: 1500 }); else window.setTimeout(rest, 300); }

  /** the planet shader: soft round lighting (no night black, NO rim glow, NO halo: owner 2026-12-21), a crisp anti-aliased silhouette, and ONE of four paint looks chosen by `uStyle` (?skystyle=1..4) */
  const PLANET_FS = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform sampler2D uMap; uniform float uSpin; uniform vec3 uRim; uniform float uSpec; uniform float uNight; uniform float uFade; uniform sampler2D uBrush; uniform float uPaint; uniform float uStyle; uniform vec4 uV1; uniform vec4 uV2; uniform vec4 uV3; uniform sampler2D uImg; uniform float uImgMode; uniform float uImgR; ' + FS_COMMON +
    ' vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }' +
    ' float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }' +
    ' float dots(vec2 p, float fq, float thr, float rad){ vec2 q = p * fq, c = floor(q), f = fract(q) - 0.5; float hv = hh(c); vec2 off = (vec2(hh(c + 3.1), hh(c + 7.7)) - 0.5) * 0.5; return step(thr, hv) * smoothstep(rad, rad * 0.55, length(f - off)); }' +
    ' float h1(float x){ return fract(sin(x * 127.1) * 43758.5453); } float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); } float pn(float a, float k, float sd){ float t = (a / 6.2831853 + 0.5) * k; float i = floor(t), f = fract(t); f = f * f * (3.0 - 2.0 * f); return mix(h1(mod(i, k) + sd), h1(mod(i + 1.0, k) + sd), f); }' +
    ' void main(){ vec3 N = normalize(vN); float ndv = max(dot(N, normalize(vV)), 0.0); float ndl = dot(N, uLight); float lit = 0.42 + 0.7 * smoothstep(-0.3, 0.85, ndl);' +
    ' vec2 bq = N.xy * 1.9 + vec2(0.37 * N.z, 0.0); vec4 br = texture2D(uBrush, bq); vec4 br2 = texture2D(uBrush, bq * 2.7 + 0.31); vec2 flow = (br.gb - 0.5) * 0.012; float st = uStyle; vec3 col; float edgeDark = 0.0;' +
    ' vec3 base0 = texture2D(uImg, vec2(0.5 + N.x * uImgR, 0.5 - N.y * uImgR)).rgb; float direct = step(0.5, uImgMode) * (1.0 - step(1.5, uImgMode));' +
    ' if (st < 1.5) { flow *= 0.7; vec4 t = texture2D(uMap, vec2(vUv.x + uSpin + flow.x, vUv.y + flow.y), uV2.x); col = t.rgb; if (uImgMode > 1.5) col = base0; float grain = (vn(N.xy * 58.0) + vn(N.xy * 131.0 + 4.0)) * 0.5 - 0.5; float pool = smoothstep(0.42, 0.78, vn(N.xy * 3.1 + 2.0) * 0.65 + vn(N.xy * 7.3) * 0.35);' +
    '   col = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, uV1.z); col = (col - 0.55) * uV1.w + 0.55; col = mix(col, vec3(1.0), uV1.y); col *= 1.0 - uV3.x * pool + grain * uV1.x + (br.r - 0.5) * 0.06;' +
    '   float fine = dots(N.xy, 46.0, 0.74, 0.34), spl = dots(N.xy, 8.5, 0.9, 0.3); col *= 1.0 - uV2.w * (fine * 0.22); col = mix(col, col * vec3(0.5, 0.46, 0.4), uV2.w * spl * 0.75); edgeDark = uV2.y; }' +
    ' else if (st < 2.5) { float ang = (sin(N.x * 4.6 + N.y * 2.7 + uSpin * 6.0) + sin(N.y * 6.3 - N.x * 2.1)) * 1.25; vec2 p = rot(N.xy, ang); vec4 s1 = texture2D(uBrush, p * vec2(1.9, 1.3) + 0.13); vec4 s2 = texture2D(uBrush, rot(N.xy, ang * 0.7 + 1.1) * vec2(3.0, 1.8) + 0.51);' +
    '   vec2 fl = (s1.gb - 0.5) * 0.05 + vec2(sin(N.y * 9.0), cos(N.x * 9.0)) * 0.008; vec4 t = texture2D(uMap, vec2(vUv.x + uSpin + fl.x, vUv.y + fl.y)); col = t.rgb;' +
    '   col *= 1.0 + (s1.r - 0.5) * 0.62 + (s2.r - 0.5) * 0.28; col += vec3(s1.g - 0.5, (s2.b - 0.5) * 0.6, s1.b - s2.g) * 0.2; float bump = (s1.r - texture2D(uBrush, p * vec2(1.9, 1.3) + 0.13 + vec2(0.012, 0.01)).r) * 9.0;' +
    '   col += vec3(1.0, 0.96, 0.85) * max(bump, 0.0) * 0.28 * smoothstep(-0.1, 0.5, ndl); col = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 1.28); edgeDark = 0.1; }' +
    ' else if (st < 3.5) { vec4 t = texture2D(uMap, vec2(vUv.x + uSpin + flow.x * 0.5, vUv.y + flow.y * 0.5)); col = t.rgb; float bris = texture2D(uBrush, vec2(bq.x * 0.3, bq.y * 8.0)).r - 0.5; float mark = smoothstep(0.36, 0.64, br.r) - 0.5;' +
    '   col = floor(col * 7.0 + 0.5) / 7.0 * 0.55 + col * 0.45; col *= 1.0 + mark * 0.2 + bris * 0.16 + (br2.r - 0.5) * 0.05; float edgeMark = smoothstep(0.5, 0.56, abs(br.r - 0.5) + 0.4); col *= 1.0 - 0.06 * (1.0 - edgeMark); edgeDark = 0.12; }' +
    ' else { vec4 t = texture2D(uMap, vec2(vUv.x + uSpin + flow.x * 0.4, vUv.y + flow.y * 0.4)); col = t.rgb; float chalk = smoothstep(0.38, 0.72, texture2D(uBrush, bq * 6.1).r * 0.7 + (br.r - 0.5) * 0.5 + 0.2);' +
    '   vec3 paper = vec3(0.93, 0.89, 0.84); col = mix(col * 0.9 + paper * 0.18, col * 1.06 + 0.03, chalk); float hatch = smoothstep(0.55, 0.9, abs(sin((N.x * 1.0 + N.y * 0.8) * 70.0 + (br.r - 0.5) * 5.0))) * (1.0 - smoothstep(0.05, 0.5, ndl));' +
    '   col *= 1.0 - hatch * 0.26; col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))), 0.05); edgeDark = 0.06; }' +
    ' col *= lit; col *= 1.0 - edgeDark * pow(1.0 - ndv, 2.2);' +
    // the generated painting shown as is (?skysrc=img): the picture already has its own outline and shading
    ' if (direct > 0.5) { col = base0 * (0.9 + 0.2 * smoothstep(-0.3, 0.85, ndl)); }' +
    // the hand-painted brown outline: an uneven band along the silhouette (thickness varies round the disc, a few thin gaps and short double strokes), crisp, no glow
    ' else if (uV2.z > 0.001) { float th = atan(N.y, N.x); float w0 = 0.032 * uV2.z * (0.62 + 0.75 * pn(th, 3.0, 3.0) + 0.3 * pn(th, 9.0, 11.0)); float gap = smoothstep(0.82, 0.9, pn(th, 4.0, 7.0)); w0 *= 1.0 - 0.72 * gap;' +
    '   float nT = sqrt(2.0 * w0 - w0 * w0); float aaw = max(fwidth(ndv), 0.004); float ring = 1.0 - smoothstep(nT - aaw, nT + aaw, ndv);' +
    '   float dbl = smoothstep(0.78, 0.86, pn(th, 3.0, 21.0)) * step(nT * 1.45, ndv) * (1.0 - smoothstep(nT * 1.45 + aaw, nT * 1.45 + aaw * 2.0 + 0.03, ndv)) * 0.7; float ink = max(ring, dbl);' +
    '   float dry = 0.88 + 0.12 * smoothstep(0.3, 0.7, texture2D(uBrush, vec2(th * 0.95493, ndv * 2.0)).r); vec3 brown = mix(vec3(0.13, 0.065, 0.03), vec3(0.2, 0.11, 0.055), pn(th, 6.0, 1.0)) * (0.95 + (br.r - 0.5) * 0.3);' +
    '   col = mix(col, brown, ink * dry * uPaint); }' +
    ' float aa = clamp(ndv / max(fwidth(ndv) * 1.4, 1e-4), 0.0, 1.0);' +
    ' gl_FragColor = vec4(col, uOpacity * uFade * aa);\n#include <colorspace_fragment>\n}';
  const CLOUD_FS = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform sampler2D uMap; uniform float uSpin; uniform float uFade; ' + FS_COMMON +
    ' void main(){ vec3 N = normalize(vN); float a = texture2D(uMap, vec2(vUv.x + uSpin, vUv.y)).a; float ndl = dot(N, uLight); float day = smoothstep(-0.2, 0.3, ndl); vec3 col = vec3(0.04) + vec3(1.0, 0.99, 0.97) * max(ndl, 0.0) * 1.05 * day;' +
    ' gl_FragColor = vec4(col, a * uOpacity * uFade);\n#include <colorspace_fragment>\n}';
  const HALO_FS = 'varying vec2 vUv; uniform vec3 uCol; uniform float uK; uniform float uFade; ' + FS_COMMON +
    ' void main(){ vec2 p = (vUv - 0.5) * 2.0 * 1.34; float d = length(p); float side = 0.35 + 0.65 * smoothstep(-0.5, 0.9, dot(normalize(p + 1e-4), normalize(uLight.xy)));' +
    ' float g = exp(-max(d - 1.0, 0.0) * 7.5) * (1.0 - smoothstep(1.0, 1.34, d)) * side; gl_FragColor = vec4(uCol, uOpacity * uFade * g * uK);\n#include <colorspace_fragment>\n}';
  type Slot = { halo: THREE.Mesh; sph: THREE.Mesh; cloud: THREE.Mesh; pm: THREE.ShaderMaterial; cm: THREE.ShaderMaterial; hm: THREE.ShaderMaterial; id: string };
  const slots: Slot[] = [0, 1, 2].map((n) => {
    const pm = mk({ uMap: { value: flat }, uSpin: { value: 0 }, uRim: { value: new THREE.Color(0.4, 0.6, 1) }, uSpec: { value: 0 }, uNight: { value: 0.05 }, uFade: { value: 1 }, uBrush: brushU, uPaint: { value: 1 }, uStyle: { value: STYLE }, uV1: { value: new THREE.Vector4(VAR.grain, VAR.wash, VAR.sat, VAR.contrast) }, uV2: { value: new THREE.Vector4(VAR.bias, VAR.wet, VAR.line, VAR.stip) }, uV3: { value: new THREE.Vector4(VAR.pool, 0, 0, 0) }, uImg: { value: flat }, uImgMode: { value: 0 }, uImgR: { value: Number(new URLSearchParams(SEARCH).get('imgr')) || 0.4 }, uPos: { value: new THREE.Vector3() }, uScl: { value: 1 } }, VS_SKY, PLANET_FS);
    const cm = mk({ uMap: { value: flatC }, uSpin: { value: 0 }, uFade: { value: 1 }, uPos: { value: new THREE.Vector3() }, uScl: { value: 1 } }, VS_SKY, CLOUD_FS);
    const hm = mk({ uCol: { value: new THREE.Color(0.3, 0.5, 1) }, uK: { value: 1 }, uFade: { value: 1 }, uPos: { value: new THREE.Vector3() }, uScl: { value: 1 } }, VS_SKY, HALO_FS, THREE.AdditiveBlending);
    const halo = ro(new THREE.Mesh(haloG, hm), 5.2), sph = ro(new THREE.Mesh(sphG, pm), 5.3), cloud = ro(new THREE.Mesh(sphG, cm), 5.4);
    halo.visible = sph.visible = cloud.visible = false;
    return { halo, sph, cloud, pm, cm, hm, id: '' };
  });
  // the halo quad's own vertex shader must not use `normal`: it is fine, PlaneGeometry has one

  // 4. the Moon ground (?ground=1): a low curved horizon at the bottom, flat lavender-grey with soft craters, lit by the planet's light from above (earthlight); fixed
  const groundMat = mk({ uAsp: { value: 0.46 }, uShift: { value: 0 }, uEarth: { value: new THREE.Color(0.35, 0.5, 0.9) } }, NDC_VS,
    'varying vec2 vUv; uniform float uAsp; uniform float uShift; uniform vec3 uEarth; ' + FS_COMMON +
    ' float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }' +
    ' void main(){ vec2 p = vUv * 2.0 - 1.0; float hor = -0.70 - 0.10 * p.x * p.x; float d = p.y - hor; if (d > 0.012) discard;' +
    ' vec2 q = vec2(p.x / uAsp * 0.5 + uShift, p.y * 1.0) * 6.0; float g = n2(q * 1.3) * 0.55 + n2(q * 3.1) * 0.3 + n2(q * 7.0) * 0.15;' +
    ' vec2 cc = vec2(p.x * 1.6 / uAsp * 0.5 + 0.18, (p.y + 0.82) * 5.5); vec2 cell = floor(cc * 0.9), f = fract(cc * 0.9) - 0.5; float rr = 0.22 + 0.2 * h2(cell); float cd = length(f - (vec2(h2(cell + 3.0), h2(cell + 7.0)) - 0.5) * 0.4) / rr; float crater = (h2(cell + 1.0) > 0.45 ? 1.0 : 0.0) * (smoothstep(1.0, 0.7, cd) * -0.5 + smoothstep(1.25, 1.0, cd) * smoothstep(0.85, 1.0, cd) * 0.45);' +
    ' float depth = clamp(-d / 0.3, 0.0, 1.0); vec3 base = mix(vec3(0.21, 0.20, 0.31), vec3(0.06, 0.057, 0.10), pow(depth, 0.6)); base *= 0.78 + 0.5 * g + crater * 0.35; base = mix(base, uEarth * 0.55, (1.0 - smoothstep(0.0, 0.07, -d)) * 0.4);' +
    ' float edge = smoothstep(0.012, -0.004, d); gl_FragColor = vec4(base, edge * uOpacity);\n#include <colorspace_fragment>\n}');
  const ground = ro(new THREE.Mesh(quadG, groundMat), 5.15); ground.visible = o.ground;

  group.add(bg, stars, ...slots.flatMap((s) => [s.sph]), ground); // no halo, no cloud shell: a crisp clean edge
  const layout = () => {
    proj.makePerspective(-TAN * (W / H) * 0.1, TAN * (W / H) * 0.1, TAN * 0.1, -TAN * 0.1, 0.1, 100);
    return skyLayout(W, H, o.pos ?? 'bottom');
  };
  let lay = layout();
  const spaceW = () => W * lay.space; // the slide spacing in px: the planet follows the finger 1:1
  const place = () => {
    lay = layout(); starMat.uniforms.uPx.value = PR; groundMat.uniforms.uAsp.value = W / H;
    const vis = skyVisible(st.pos, RELEASED.length).sort((p, q) => Math.abs(p.off) - Math.abs(q.off)).slice(0, 3);
    slots.forEach((s, n) => {
      const v = vis[n]; const on = !!v; s.halo.visible = s.sph.visible = on; s.cloud.visible = false;
      if (!v) return;
      const locked = !RELEASED[v.i], id = locked ? 'mercury' : PL_IDS[v.i], look = locked ? LOCK_LOOK : LOOK[id], e = locked ? LOCK_TEX : tex[id];
      if (s.id !== id) { s.id = id; }
      const kk = locked ? 0.85 : !e?.ok ? 0 : o.reduced ? 1 : Math.min(1, Math.max(0, (nowT - e.at) / 0.7)), a = Math.abs(v.off), ent = skyEntrance(progress, o.reduced), fade = (1 - Math.min(1, a) * 0.35) * kk * ent.fade, sc = lay.R * (1 - 0.06 * Math.min(1, a)) * ent.scale;
      const x = v.off * lay.spacing, y = lay.cy - a * lay.R * 0.05 - ent.rise * lay.R;
      s.sph.position.set(x, y, -DIST); s.sph.scale.setScalar(sc);
      s.halo.position.set(x, y, -DIST); s.halo.scale.setScalar(sc * 2 * 1.34);
      s.pm.uniforms.uPos.value.set(x, y, -DIST); s.pm.uniforms.uScl.value = sc; s.hm.uniforms.uPos.value.set(x, y, -DIST); s.hm.uniforms.uScl.value = sc * 2 * 1.34; s.cm.uniforms.uPos.value.set(x, y, -DIST); s.cm.uniforms.uScl.value = sc * 1.014;
      s.pm.uniforms.uPaint.value = locked ? 0 : 1; const it = locked ? null : imgTex[id]; s.pm.uniforms.uImg.value = it ?? flat; s.pm.uniforms.uImgMode.value = it ? (SRC === 'img' ? 1 : 2) : 0;
      s.pm.uniforms.uMap.value = locked ? lockFlat : e?.map ?? flat; s.pm.uniforms.uSpin.value = spin * (id === 'jupiter' ? 1.6 : 1) + (id === 'mercury' ? 0.4 : 0); s.pm.uniforms.uFade.value = fade;
      s.pm.uniforms.uRim.value.setRGB(look.rim[0], look.rim[1], look.rim[2]); s.pm.uniforms.uSpec.value = look.spec; s.pm.uniforms.uNight.value = look.night;
      s.hm.uniforms.uCol.value.setRGB(look.halo[0], look.halo[1], look.halo[2]); s.hm.uniforms.uK.value = look.haloK * 0.55; s.hm.uniforms.uFade.value = fade;
      if (!locked && look.cloud && e?.clOk) { s.cloud.visible = true; s.cloud.position.copy(s.sph.position); s.cloud.scale.setScalar(sc * 1.014); s.cm.uniforms.uMap.value = e.cloud ?? flatC; s.cm.uniforms.uSpin.value = spin * 1.35 + 0.1; s.cm.uniforms.uFade.value = fade; }
    });
    const sh = st.pos * SKY.parallax.stars * 0.5;
    starMat.uniforms.uShift.value = sh; bgMat.uniforms.uShift.value = st.pos * SKY.parallax.nebula * 0.5;
    groundMat.uniforms.uShift.value = st.pos * SKY.parallax.ground;
  };
  const apply = () => { U.uOpacity.value = progress; };

  const lo = RELEASED.indexOf(true), hi = RELEASED.lastIndexOf(true);
  let tapDown: { x: number; y: number; t: number } | null = null;
  const setProgress = (p: number) => { progress = p; group.visible = p > 0.001; apply(); if (group.visible) place(); };
  const tick = (t: number) => {
    const dt = lastT < 0 ? 0 : Math.min(0.1, t - lastT); lastT = t; nowT = t;
    if (!group.visible) return;
    if (!o.reduced) spin += dt * 0.0042; // one turn in about 4 minutes
    st = skyStep(st, dt, o.reduced);
    starMat.uniforms.uTime.value = o.reduced ? 0 : t;
    place();
  };
  const setPlanet = (id: string) => { const i = PL_IDS.indexOf(id); if (i < 0 || i === st.target) return; st = skyGo(st, i, RELEASED); };
  const setView = (w: number, h: number, pr?: number) => { W = Math.max(1, w); H = Math.max(1, h); if (pr) PR = pr; if (group.visible) place(); };
  const pointer: SkyBg['pointer'] = (type, x, y, t) => {
    if (type === 'down') { if (!skyZoneHit(y, H, o.pos ?? 'bottom', W) || !group.visible) return false; tapDown = { x, y, t }; st = skyDown(st, x, t); return true; }
    if (!st.drag) return false;
    if (type === 'move') { st = skyMove(st, x, t, spaceW(), lo, hi); return true; }
    const r = skyUp(st, spaceW(), RELEASED); st = r.state;
    const still = tapDown && Math.hypot(x - tapDown.x, y - tapDown.y) < 8 && t - tapDown.t < 400; tapDown = null;
    if (still) { // a still tap: only the peeking neighbours answer (>= 44 px wide); the planet itself does nothing
      const side = skyTapSide(x, W);
      if (side) { const j = st.index + side; if (j >= 0 && j < RELEASED.length) { if (RELEASED[j]) { st = skyGo(st, j, RELEASED); o.onPick(PL_IDS[j]); } else o.onLocked(); } }
      return true;
    }
    if (r.picked != null) o.onPick(PL_IDS[r.picked]); else if (r.locked) o.onLocked();
    return true;
  };
  return {
    group, setProgress, tick, setFolder: () => undefined, setPlanet, setView, pointer, state: () => st, ready: () => PL_IDS.every((id) => !LOOK[id] || (tex[id]?.ok && tex[id]?.clOk)),
    dispose: () => { window.clearTimeout(paintTimer); [quadG, sphG, haloG, starG].forEach((g) => g.dispose()); [bgMat, starMat, groundMat, ...slots.flatMap((s) => [s.pm, s.cm, s.hm])].forEach((m) => m.dispose()); nebTex.dispose(); brushTex.dispose(); brushU.value.dispose(); flat.dispose(); flatC.dispose(); for (const e of Object.values(tex)) { if (e.map !== flat) e.map.dispose(); if (e.cloud && e.cloud !== flatC) e.cloud.dispose(); } },
    stats: { tris: 2 + 4 + 3 * segs[0] * segs[1] * 2 + 2, draws: 6 },
  };
}
