'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { buildEar, earSpec, EAR_KINDS, EAR_LABEL, type EarKind } from './ears';

/**
 * Member 3D lab (client 2026-12-16): the hood-up 4.3-head figure made with Tripo from four painted views.
 * Orbit, robe recolour (tint mask: only the red wool changes, brooch / trim / boots / skin stay), ear swap (5 separate
 * meshes on hood sockets), the face as a decal slot (per-view painted face windows), a walk-from-behind preview and the
 * old walker.glb beside it. ?yaw= ?pitch= ?zoom= ?lod=5k ?robe=0..8 ?ear=fox.. ?decal=0|1 ?dmode=turn|fixed ?view=orbit|walk ?cmp=0|1 ?t= (freeze time)
 */
const BASE = '/lab/member3d';
const ROBES = [
  { name: '赤', dh: 0, sk: 1, vk: 1 },
  { name: 'だいだい', dh: 22, sk: 1, vk: 1.05 },
  { name: 'きいろ', dh: 44, sk: 0.95, vk: 1.15 },
  { name: 'みどり', dh: 105, sk: 0.85, vk: 0.9 },
  { name: 'あお緑', dh: 160, sk: 0.85, vk: 0.95 },
  { name: 'あお', dh: 205, sk: 0.95, vk: 1 },
  { name: 'むらさき', dh: 255, sk: 0.85, vk: 1 },
  { name: 'ももいろ', dh: 318, sk: 0.8, vk: 1.15 },
  { name: 'ふか紅', dh: 345, sk: 1, vk: 0.85 },
];
const FURS = [
  { name: 'こげ茶', c: '#5a3322', i: '#e8b9a6' },
  { name: 'きつね色', c: '#c4702f', i: '#f6dcc4' },
  { name: 'はいいろ', c: '#8d8f98', i: '#e9dfe0' },
  { name: 'くろ', c: '#2b2528', i: '#c9a0a4' },
  { name: 'クリーム', c: '#e6cfa6', i: '#f7e4e0' },
];
const SKINS = [
  { name: 'もとの色', m: [1, 1, 1] },
  { name: 'うす', m: [1.0, 1.12, 1.2] },
  { name: 'あかるい', m: [1.0, 1.06, 1.08] },
  { name: 'こい', m: [0.86, 0.8, 0.76] },
  { name: 'ふかい', m: [0.66, 0.6, 0.58] },
];
const FSTATES: [string, string][] = [['neutral', 'ふつう'], ['talk', 'しゃべる'], ['blink', 'まばたき'], ['v_a', 'あ'], ['v_i', 'い'], ['v_u', 'う'], ['v_e', 'え'], ['v_o', 'お'], ['x_smile', 'にこ'], ['x_surprise', 'びっくり'], ['x_sad', 'しょんぼり']];
const CLIPS: [string, string][] = [['none', '動かない(今の揺れ)'], ['idle', 'たちどまり'], ['walk', 'あるく'], ['run', 'はしる'], ['wave', '手をふる'], ['cheer', 'ばんざい']];
const OVAL = { y0: 0.80, y1: 0.93, hx: 0.075, z0: 0.0 };
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

type Dec = 'turn' | 'fixed';

function rgb2hsv(r: number, g: number, b: number) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx === 0 ? 0 : d / mx, mx];
}
function hsv2rgb(h: number, s: number, v: number) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

/** robe tint: the red wool is found by hue/saturation (skin is orange-ish and lighter, trim is pale, brooch blue, trousers dark) */
function makeTinter(img: CanvasImageSource & { width: number; height: number }) {
  const w = img.width, h = img.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0);
  const src = x.getImageData(0, 0, w, h);
  const mask = new Float32Array(w * h);
  const skin = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const [hh, s, v] = rgb2hsv(src.data[i * 4] / 255, src.data[i * 4 + 1] / 255, src.data[i * 4 + 2] / 255);
    const dh = Math.min(hh, 360 - hh); // distance from red
    const hue = 1 - Math.min(1, Math.max(0, (dh - 12) / 8)); // red up to 12 deg, gone by 20
    const sat = Math.min(1, Math.max(0, (s - 0.42) / 0.14));
    const val = Math.min(1, Math.max(0, (v - 0.12) / 0.1));
    mask[i] = hue * sat * val;
    // skin: orange, light, medium saturation (the face oval, hands, neck)
    const hs = Math.min(1, Math.max(0, (hh - 12) / 4)) * (1 - Math.min(1, Math.max(0, (hh - 34) / 6)));
    skin[i] = hs * Math.min(1, Math.max(0, (s - 0.2) / 0.1)) * (1 - Math.min(1, Math.max(0, (s - 0.62) / 0.1))) * Math.min(1, Math.max(0, (v - 0.55) / 0.1));
  }
  const out = x.createImageData(w, h);
  let hole: Uint8Array | null = null;
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return {
    tex,
    skin,
    w, h,
    setHole(m: Uint8Array) { hole = m; },
    apply(k: { dh: number; sk: number; vk: number }, sm: number[] = [1, 1, 1]) {
      for (let i = 0; i < w * h; i++) {
        const m = mask[i];
        const o = i * 4;
        const sk2 = skin[i];
        if (sk2 > 0.01 && (sm[0] !== 1 || sm[1] !== 1 || sm[2] !== 1)) {
          for (let c = 0; c < 3; c++) out.data[o + c] = Math.min(255, src.data[o + c] * (1 + (sm[c] - 1) * sk2));
          out.data[o + 3] = hole && hole[i] ? 0 : 255;
          continue;
        }
        if (m < 0.01 || k.dh === 0 && k.sk === 1 && k.vk === 1) {
          out.data[o] = src.data[o]; out.data[o + 1] = src.data[o + 1]; out.data[o + 2] = src.data[o + 2]; out.data[o + 3] = hole && hole[i] ? 0 : 255;
          continue;
        }
        const [hh, s, v] = rgb2hsv(src.data[o] / 255, src.data[o + 1] / 255, src.data[o + 2] / 255);
        const [r, g, b] = hsv2rgb((hh + k.dh + 360) % 360, Math.min(1, s * k.sk), Math.min(1, v * k.vk));
        out.data[o] = (src.data[o] / 255 * (1 - m) + r * m) * 255;
        out.data[o + 1] = (src.data[o + 1] / 255 * (1 - m) + g * m) * 255;
        out.data[o + 2] = (src.data[o + 2] / 255 * (1 - m) + b * m) * 255;
        out.data[o + 3] = hole && hole[i] ? 0 : 255;
      }
      x.putImageData(out, 0, 0);
      tex.needsUpdate = true;
    },
  };
}


// ---- face: hood-down painted heads (hair + face + neck, 2x res) crossfaded by camera angle, depth-tested inside the hood ----
const FACES = '/rig/member-43d/faces';
const HEAD_ID = 'p1', HEAD_ANIMAL = 'fox';
const HEAD_K = 0.000624 * 0.8; // world units per painted pixel
const HEAD_Z = 0.045; // plane depth on the head pivot (just in front of the blank oval)
const HEAD_ANCHOR: Record<'front' | 'q3' | 'side', [number, number]> = { front: [161.5, 250], q3: [161, 259], side: [244, 257] };
const HEAD_SCALE = 1.118; // atlas (json) px -> head px
const JSON_EYE: Record<string, [number, number]> = { front: [420.1, 459], q3: [451.4, 457.4] };
const CROWN: Record<string, [number, number]> = { front: [140, 185], q3: [150, 195], side: [150, 195] };
type HeadKey = 'front' | 'q3' | 'side';
type FState = { eyes: string; mouth: string };
const MOUTHS = ['v_a', 'v_i', 'v_u', 'v_e', 'v_o', 'v_m'];
/** state names: neutral, blink, talk (auto), v_a.., x_smile, x_surprise, x_sad */
function faceState(name: string, t: number): FState {
  if (name === 'talk') {
    const m = MOUTHS[Math.floor(t * 8) % MOUTHS.length];
    const ph = t % 4;
    const e = ph > 3.7 ? (ph > 3.85 ? 'blink_100' : 'blink_67') : '';
    return { eyes: e, mouth: Math.floor(t * 8) % 7 === 6 ? '' : m };
  }
  if (name === 'blink') return { eyes: 'blink_100', mouth: '' };
  if (name === 'neutral') return { eyes: '', mouth: '' };
  return { eyes: name.startsWith('x_') ? name : '', mouth: name };
}
function makeHeadMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: null }, op: { value: 1 }, sm: { value: new THREE.Vector3(1, 1, 1) }, shade: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform float op; uniform vec3 sm; uniform float shade; varying vec2 vUv;
      vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-10)),d/(q.x+1e-10),q.x); }
      void main(){
        vec4 c = texture2D(map, vUv);
        vec3 lin = c.rgb;
        vec3 hsv = rgb2hsv(lin);
        float hd = hsv.x * 360.;
        float skin = smoothstep(12.,16.,hd) * (1.-smoothstep(34.,40.,hd)) * smoothstep(0.2,0.3,hsv.y) * (1.-smoothstep(0.62,0.72,hsv.y)) * smoothstep(0.55,0.65,hsv.z);
        lin *= mix(vec3(1.), sm, skin);
        // shared soft inner-hood shadow: top (forehead under the hood), sides, and a little under the chin
        float top = smoothstep(0.50, 0.86, vUv.y);
        float side = smoothstep(0.30, 0.0, vUv.x) * 0.5 + smoothstep(0.70, 1.0, vUv.x) * 0.5;
        float dark = clamp(top * 0.42 + side * 0.22, 0., 0.55) * shade;
        lin *= mix(vec3(1.), vec3(0.50, 0.28, 0.30), dark / 0.55 * 0.55);
        float a = c.a * op * smoothstep(0.0, 0.09, vUv.y);
        gl_FragColor = vec4(lin, a);
        #include <colorspace_fragment>
      }`,
  });
}
function loadImg(src: string, cb: () => void) {
  const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = cb; im.src = src; return im;
}
function makeHeads(onLoad: () => void) {
  const img: Record<string, HTMLImageElement> = {};
  const atl: Record<string, HTMLImageElement> = {};
  let info: Record<string, { states: { mouth: number[]; eyes: number[]; cells: Record<string, { m?: number[]; e?: number[] }> } }> | null = null;
  for (const k of ['front', 'q3', 'side'] as const) img[k] = loadImg(`${FACES}/${HEAD_ID}-head-${HEAD_ANIMAL}-${k}.webp`, onLoad);
  for (const k of ['front', 'q3']) atl[k] = loadImg(`${FACES}/${HEAD_ID}-${k}-states.webp`, onLoad);
  fetch(`${FACES}/${HEAD_ID}.json`).then((r) => r.json()).then((j) => { info = j; onLoad(); }).catch(() => undefined);
  const cache = new Map<string, { tex: THREE.CanvasTexture; w: number; h: number }>();
  return {
    get(k: HeadKey, st: FState) {
      const key = `${k}|${st.eyes}|${st.mouth}`;
      const hit = cache.get(key);
      if (hit) return hit;
      const base = img[k];
      if (!base || !base.complete || !base.naturalWidth) return null;
      if (k !== 'side' && (!info || !atl[k].complete || !atl[k].naturalWidth)) return null;
      const w = base.naturalWidth, h = base.naturalHeight;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d')!;
      x.drawImage(base, 0, 0);
      if (k !== 'side' && info && (st.eyes || st.mouth)) {
        const inf = info[k].states;
        const [ex, ey] = JSON_EYE[k];
        const an = HEAD_ANCHOR[k];
        const put = (cell: number[] | undefined, rect: number[]) => {
          if (!cell) return;
          const dx = an[0] + (rect[0] - ex) * HEAD_SCALE, dy = an[1] + (rect[1] - ey) * HEAD_SCALE;
          x.drawImage(atl[k], cell[0], cell[1], rect[2], rect[3], dx, dy, rect[2] * HEAD_SCALE, rect[3] * HEAD_SCALE);
        };
        if (st.eyes) put(inf.cells[st.eyes]?.e, inf.eyes);
        if (st.mouth) put(inf.cells[st.mouth]?.m, inf.mouth);
      }
      // the painted ears and crown above the hair are cut away (the 3D hood and ear meshes replace them)
      const [y0, y1] = CROWN[k];
      x.globalCompositeOperation = 'destination-out';
      const g = x.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, y1);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.minFilter = THREE.LinearMipmapLinearFilter;
      const r = { tex, w, h };
      cache.set(key, r);
      return r;
    },
    dispose() { cache.forEach((v) => v.tex.dispose()); cache.clear(); },
  };
}

const q = () => new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

export function Member3dLab() {
  const host = useRef<HTMLDivElement>(null);
  const P = useRef(q());
  const [yaw, setYaw] = useState(Number(P.current.get('yaw') ?? 0));
  const [pitch, setPitch] = useState(Number(P.current.get('pitch') ?? 4));
  const [zoom, setZoom] = useState(Number(P.current.get('zoom') ?? 1));
  const [lod, setLod] = useState(P.current.get('lod') === '5k');
  const [robe, setRobe] = useState(Number(P.current.get('robe') ?? 0));
  const [ear, setEar] = useState<EarKind>((P.current.get('ear') as EarKind) || 'fox');
  const [skin, setSkin] = useState(Number(P.current.get('skin') ?? 0));
  const [fur, setFur] = useState(Number(P.current.get('fur') ?? 0));
  const [decal, setDecal] = useState(P.current.get('decal') !== '0');
  const [dmode, setDmode] = useState<Dec>((P.current.get('dmode') as Dec) || 'turn');
  const [view, setView] = useState<'orbit' | 'walk'>(P.current.get('view') === 'walk' ? 'walk' : 'orbit');
  const [cmp, setCmp] = useState(P.current.get('cmp') !== '0');
  const [fstate, setFstate] = useState(P.current.get('fs') ?? 'neutral');
  const [shade, setShade] = useState(Number(P.current.get('shade') ?? 1));
  const [hscale, setHscale] = useState(Number(P.current.get('hs') ?? 1));
  const [hdy, setHdy] = useState(Number(P.current.get('hdy') ?? 0));
  const [hz, setHz] = useState(Number(P.current.get('hz') ?? 0));
  const [clip, setClip] = useState(P.current.get('clip') ?? 'none');
  const [info, setInfo] = useState('');
  // live values for the render loop
  const S = useRef({ yaw, pitch, zoom, lod, robe, skin, ear, fur, decal, dmode, view, cmp, fstate, shade, hscale, hdy, hz, clip });
  S.current = { yaw, pitch, zoom, lod, robe, skin, ear, fur, decal, dmode, view, cmp, fstate, shade, hscale, hdy, hz, clip };
  const api = useRef<{ ready: boolean; refresh: () => void } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const frozen = P.current.get('t');
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0xdbe4f3);
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    const scene = new THREE.Scene();
    const scene2 = new THREE.Scene(); // the old walker (own scene so each viewport has its own pose)
    const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
    let alive = true;
    const heads = makeHeads(() => { headDirty = true; });
    let headDirty = true;

    // ground disc (walk mode) with stripes that run toward the camera
    const gc = document.createElement('canvas'); gc.width = 64; gc.height = 256;
    const gx = gc.getContext('2d')!;
    gx.fillStyle = '#c9d5c0'; gx.fillRect(0, 0, 64, 256);
    gx.fillStyle = '#b9c8ae'; gx.fillRect(0, 0, 64, 128);
    gx.fillStyle = '#e8e1c8'; gx.fillRect(28, 0, 8, 70);
    const gtex = new THREE.CanvasTexture(gc);
    gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(1, 6); gtex.colorSpace = THREE.SRGBColorSpace;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 14), new THREE.MeshBasicMaterial({ map: gtex }));
    ground.rotation.x = -Math.PI / 2;
    const ground2 = ground.clone();
    scene.add(ground);
    scene2.add(ground2);
    const mkShadow = () => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d')!;
      const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
      g.addColorStop(0, 'rgba(70,40,80,0.4)'); g.addColorStop(1, 'rgba(70,40,80,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.002;
      return m;
    };
    scene.add(mkShadow());
    scene2.add(mkShadow());

    // ---- the member figure (hero or 5k LOD) -----------------------------------------------------------------
    const rig = new THREE.Group(); // walk bob / sway lives here
    const turn = new THREE.Group(); // the model itself
    rig.add(turn);
    scene.add(rig);
    const state = { model: null as THREE.Object3D | null, mesh: null as THREE.Mesh | null, tinter: null as ReturnType<typeof makeTinter> | null, loaded: '', head: new THREE.Vector3(0, 0.87, 0), faceZ: 0.07, sock: [] as THREE.Vector3[] };
    const earGroup = new THREE.Group();
    const decalGroup = new THREE.Group();
    const layers = (['front', 'q3', 'side'] as const).map((k, i) => {
      const mat = makeHeadMat();
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      pl.renderOrder = 10 + i;
      decalGroup.add(pl);
      return { k, mat, pl };
    });
    // dark inner-hood backdrop behind the head (what the cut-out oval used to show: the inside of the hood)
    const bc = document.createElement('canvas'); bc.width = bc.height = 128;
    const bx = bc.getContext('2d')!;
    const bg = bx.createRadialGradient(64, 64, 10, 64, 64, 62);
    bg.addColorStop(0, 'rgba(38,16,22,1)'); bg.addColorStop(0.72, 'rgba(38,16,22,1)'); bg.addColorStop(1, 'rgba(38,16,22,0)');
    bx.fillStyle = bg; bx.fillRect(0, 0, 128, 128);
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.26), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, depthWrite: false }));
    backdrop.position.set(0, -0.015, HEAD_Z - 0.006); backdrop.renderOrder = 9;
    decalGroup.add(backdrop);
    turn.add(earGroup, decalGroup);
    const outerM = new THREE.MeshBasicMaterial({ color: 0x5a3322 });
    const innerM = new THREE.MeshBasicMaterial({ color: 0xe8b9a6, side: THREE.DoubleSide });
    let earKind: EarKind | '' = '';
    let mixer: THREE.AnimationMixer | null = null;
    let clips: Record<string, THREE.AnimationAction> = {};
    let curClip = '';
    let lastT = 0;

    const rebuildEars = () => {
      const s = S.current;
      earGroup.clear();
      if (!state.mesh) return;
      const fr = FURS[s.fur];
      outerM.color.set(fr.c); innerM.color.set(fr.i);
      const spec = earSpec(s.ear);
      const ray = new THREE.Raycaster();
      for (const side of [-1, 1]) {
        // the socket: where a vertical ray at the ear's x meets the hood top (found on the model, so it works for any hood)
        ray.set(new THREE.Vector3(side * spec.spread, 1.3, state.head.z - 0.01), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObject(state.mesh, false)[0];
        const y = hit ? hit.point.y : 0.97;
        const e = buildEar(s.ear, outerM, innerM);
        e.position.set(side * spec.spread, y - spec.sink, state.head.z - 0.01);
        e.rotation.z = -side * spec.tilt;
        e.rotation.x = -0.12;
        earGroup.add(e);
      }
      earKind = s.ear;
    };

    const loadModel = (lodOn: boolean) => {
      const rigged = S.current.clip !== 'none';
      const file = rigged ? 'member-rig.glb' : lodOn ? 'member-lod5k.glb' : 'member-hero.glb';
      if (state.loaded === file) return;
      state.loaded = file;
      loader.load(`${BASE}/${file}`, (g) => {
        if (!alive || state.loaded !== file) return;
        if (state.model) { turn.remove(state.model); }
        const obj = g.scene;
        let mesh: THREE.Mesh | null = null;
        obj.traverse((m) => { if ((m as THREE.Mesh).isMesh && !mesh) mesh = m as THREE.Mesh; });
        mixer = null; clips = {};
        if (rigged) {
          const sm = mesh as unknown as THREE.SkinnedMesh; sm.frustumCulled = false;
          mixer = new THREE.AnimationMixer(obj);
          for (const c of g.animations) clips[c.name] = mixer.clipAction(c);
          const sock = obj.getObjectByName('head_socket');
          if (sock) { obj.updateMatrixWorld(true); const wp = sock.getWorldPosition(new THREE.Vector3()); earGroup.position.copy(wp).multiplyScalar(-1); sock.add(earGroup); decalGroup.visible = false; }
        } else { if (earGroup.parent !== turn) { turn.add(earGroup); earGroup.position.set(0, 0, 0); } }
        const mm = mesh as unknown as THREE.Mesh;
        const old = mm.material as THREE.MeshStandardMaterial;
        const map = old.map!;
        // the painted look: unlit colour map, recoloured by the tint mask
        const tinter = makeTinter(map.image as never);
        mm.material = new THREE.MeshBasicMaterial({ map: tinter.tex, alphaTest: 0.5, side: THREE.DoubleSide });
        // the blank skin oval is cut out of the model (alpha hole in the colour map): the painted head plane replaces it
        mm.updateMatrixWorld(true);
        if (!rigged) {
          const g = mm.geometry, pos = g.attributes.position, uv = g.attributes.uv, ix = g.index!;
          const hc = document.createElement('canvas'); hc.width = tinter.w; hc.height = tinter.h;
          const hx = hc.getContext('2d')!; hx.fillStyle = '#fff'; hx.strokeStyle = '#fff'; hx.lineWidth = 3;
          const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
          let nOval = 0;
          for (let f = 0; f < ix.count; f += 3) {
            const ids = [ix.getX(f), ix.getX(f + 1), ix.getX(f + 2)];
            const cen = new THREE.Vector3();
            ids.forEach((id, j) => { v[j].fromBufferAttribute(pos, id).applyMatrix4(mm.matrixWorld); cen.add(v[j]); });
            cen.multiplyScalar(1 / 3);
            if (cen.y < OVAL.y0 || cen.y > OVAL.y1 || Math.abs(cen.x) > OVAL.hx || cen.z < OVAL.z0) continue;
            const cu = (uv.getX(ids[0]) + uv.getX(ids[1]) + uv.getX(ids[2])) / 3, cv = (uv.getY(ids[0]) + uv.getY(ids[1]) + uv.getY(ids[2])) / 3;
            if (tinter.skin[Math.min(tinter.h - 1, Math.floor(cv * tinter.h)) * tinter.w + Math.min(tinter.w - 1, Math.floor(cu * tinter.w))] < 0.5) continue;
            nOval++;
            hx.beginPath();
            ids.forEach((id, j) => { const X = uv.getX(id) * tinter.w, Y = uv.getY(id) * tinter.h; if (j) hx.lineTo(X, Y); else hx.moveTo(X, Y); });
            hx.closePath(); hx.fill(); hx.stroke();
          }
          const im = hx.getImageData(0, 0, tinter.w, tinter.h).data;
          const hole = new Uint8Array(tinter.w * tinter.h);
          for (let i = 0; i < hole.length; i++) hole[i] = im[i * 4] > 128 ? 1 : 0;
          tinter.setHole(hole);
          (window as unknown as { __oval?: number }).__oval = nOval;
        }
        tinter.apply(ROBES[S.current.robe], SKINS[S.current.skin].m);
        turn.add(obj);
        state.model = obj; state.mesh = mm; state.tinter = tinter;
        let tris = 0; const gi = mm.geometry.index; tris = (gi ? gi.count : mm.geometry.attributes.position.count) / 3;
        // face slot: where a ray at the face height meets the face oval
        mm.updateMatrixWorld(true);
        const ray = new THREE.Raycaster(new THREE.Vector3(0, 0.865, 1), new THREE.Vector3(0, 0, -1));
        const h = ray.intersectObject(mm, false)[0];
        state.faceZ = h ? h.point.z : 0.07;
        state.head.set(0, 0.865, state.faceZ - 0.05);
        const kb = new THREE.Box3().setFromObject(obj);
        setInfo(`${Math.round(tris).toLocaleString()} tris · ${file} · size ${kb.getSize(new THREE.Vector3()).toArray().map((n) => n.toFixed(2)).join('x')}`);
        rebuildEars();
        loadedFlag();
      });
    };
    let loads = 0;
    const loadedFlag = () => { loads++; };

    // ---- the old walker ------------------------------------------------------------------------------------
    const old = { obj: null as THREE.Object3D | null };
    loader.load('/lab/uranus-town/walker.glb', (g) => {
      if (!alive) return;
      const o = g.scene; const box = new THREE.Box3().setFromObject(o);
      const sc = 1 / (box.max.y - box.min.y);
      const wrap = new THREE.Group(); o.scale.setScalar(sc); o.position.y = -box.min.y * sc; wrap.add(o);
      const mm = (() => { let m: THREE.Mesh | null = null; o.traverse((c) => { if ((c as THREE.Mesh).isMesh && !m) m = c as THREE.Mesh; }); return m as unknown as THREE.Mesh; })();
      const om = mm.material as THREE.MeshStandardMaterial; if (om.map) om.map.colorSpace = THREE.SRGBColorSpace;
      mm.material = new THREE.MeshBasicMaterial({ map: om.map ?? null, color: om.map ? 0xffffff : om.color });
      old.obj = wrap; scene2.add(wrap); loadedFlag();
    });

    // ---- sizing and the frame --------------------------------------------------------------------------------
    const size = { w: 1, h: 1 };
    const fit = () => {
      const r = el.getBoundingClientRect();
      size.w = Math.max(1, r.width); size.h = Math.max(1, r.height);
      renderer.setSize(size.w, size.h, false);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);

    const start = performance.now();
    let raf = 0;
    let lastClip = true; let lastLod: boolean | null = null, lastRobe = -1, lastFur = -1, lastSkin = -1;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const s = S.current;
      if (lastLod !== s.lod || lastClip !== (s.clip === 'none')) { lastLod = s.lod; lastClip = s.clip === 'none'; state.loaded = ''; loadModel(s.lod); }
      if (state.tinter && (lastRobe !== s.robe || lastSkin !== s.skin)) { lastRobe = s.robe; lastSkin = s.skin; state.tinter.apply(ROBES[s.robe], SKINS[s.skin].m); }
      if (state.mesh && (earKind !== s.ear || lastFur !== s.fur)) { lastFur = s.fur; rebuildEars(); }
      const t = frozen !== null ? Number(frozen) : (performance.now() - start) / 1000;
      const walk = s.view === 'walk';
      const rigOn = mixer !== null && s.clip !== 'none';
      if (rigOn && mixer) {
        if (curClip !== s.clip && clips[s.clip]) { Object.values(clips).forEach((c) => c.stop()); clips[s.clip].reset().play(); curClip = s.clip; }
        mixer.update(Math.min(0.1, t - lastT > 0 ? t - lastT : 0.016)); // t may be frozen: step by the real frame time instead
        if (frozen !== null && clips[s.clip]) { clips[s.clip].time = Number(frozen) % clips[s.clip].getClip().duration; mixer.update(0); }
      }
      lastT = t;
      const two = s.cmp;
      const W = size.w, H = size.h;
      const yawR = THREE.MathUtils.degToRad(s.yaw), pitR = THREE.MathUtils.degToRad(s.pitch);
      renderer.setScissorTest(true);
      renderer.clear();
      const cells = two ? [[0, 0, W / 2, H, scene], [W / 2, 0, W / 2, H, scene2]] as const : ([[0, 0, W, H, scene]] as const);
      // walk: the figures face away (-z... we turn them 180) and bob; camera is behind and a little above
      const ph = t * 5.2;
      const bob = Math.abs(Math.sin(ph)) * 0.018, sway = Math.sin(ph) * 0.03;
      gtex.offset.y = -(t * 0.9) % 1;
      for (const [x, y, w, h, sc] of cells) {
        renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
        cam.aspect = w / h;
        const dist = (walk ? 2.2 : 2.35) / s.zoom * (cam.aspect < 0.8 ? 0.8 / Math.max(0.35, cam.aspect) * 0.82 : 1);
        if (walk) { cam.position.set(0, 0.95, dist); cam.lookAt(0, 0.5, 0); }
        else { cam.position.set(Math.sin(yawR) * Math.cos(pitR) * dist, 0.5 + Math.sin(pitR) * dist, Math.cos(yawR) * Math.cos(pitR) * dist); cam.lookAt(0, 0.5 + 0.45 * Math.max(0, 1 - 1 / s.zoom), 0); }
        cam.updateProjectionMatrix();
        ground.visible = ground2.visible = walk;
        if (sc === scene) {
          const sb = walk && !rigOn; rig.position.y = sb ? bob : 0; rig.rotation.z = sb ? sway : 0; rig.rotation.x = walk ? 0.05 : 0;
          turn.rotation.y = walk ? Math.PI + Math.sin(ph * 0.5) * 0.06 : 0;
          const a = walk ? Math.PI : Math.atan2(cam.position.x, cam.position.z);
          const ad = Math.abs(THREE.MathUtils.radToDeg(a));
          const sgn = a >= 0 ? 1 : -1;
          // view weights: front -> q3 -> side, crossfaded; the lower layer stays opaque, the upper fades in
          const wt = { front: 0, q3: 0, side: 0 };
          let lower: 'front' | 'q3' | 'side' = 'front', upper: 'front' | 'q3' | 'side' = 'front', u = 0;
          if (ad < 12) { lower = 'front'; upper = 'front'; }
          else if (ad < 38) { lower = 'front'; upper = 'q3'; u = (ad - 12) / 26; }
          else if (ad < 56) { lower = 'q3'; upper = 'q3'; }
          else if (ad < 84) { lower = 'q3'; upper = 'side'; u = (ad - 56) / 28; }
          else { lower = 'side'; upper = 'side'; }
          u = u * u * (3 - 2 * u);
          wt[lower] = 1; if (upper !== lower) wt[upper] = u;
          if (u > 0.985) wt[lower] = 0;
          const st = faceState(s.fstate, t);
          const sm = SKINS[s.skin].m;
          for (const L of layers) {
            const w = wt[L.k];
            L.pl.visible = w > 0.002 && s.decal && !walk && ad < 100;
            if (!L.pl.visible) continue;
            const flip = L.k !== 'front' && sgn > 0;
            const g = heads.get(L.k, st);
            if (!g) { L.pl.visible = false; continue; }
            L.mat.uniforms.map.value = g.tex;
            L.mat.uniforms.op.value = w;
            L.mat.uniforms.sm.value.set(sm[0], sm[1], sm[2]);
            L.mat.uniforms.shade.value = s.shade;
            const K = HEAD_K * s.hscale;
            L.pl.scale.set((flip ? -1 : 1) * g.w * K, g.h * K, 1);
            const an = HEAD_ANCHOR[L.k];
            L.pl.position.set(-(an[0] - g.w / 2) * K * (flip ? -1 : 1), (an[1] - g.h / 2) * K + s.hdy / 1000, HEAD_Z + s.hz / 1000);
          }
          decalGroup.position.copy(state.head);
          const clampA = Math.max(-1.3, Math.min(1.3, a));
          decalGroup.rotation.y = s.dmode === 'turn' ? clampA : 0;
          decalGroup.visible = s.decal && !walk && ad < 100;
        }
        renderer.render(sc, cam);
      }
      if (old.obj) {
        old.obj.rotation.y = walk ? Math.PI + Math.sin(ph * 0.5) * 0.06 : 0;
        old.obj.position.y = walk ? bob : 0; old.obj.rotation.z = walk ? sway : 0; old.obj.rotation.x = walk ? 0.05 : 0;
      }
      (window as unknown as { __ready?: boolean }).__ready = loads >= 2 && !!state.mesh && (!!old.obj);
    };
    raf = requestAnimationFrame(draw);

    // pointer orbit + pinch zoom
    const pts = new Map<number, { x: number; y: number }>();
    let pd = 0;
    const dn = (e: PointerEvent) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); renderer.domElement.setPointerCapture(e.pointerId); pd = 0; };
    const mv = (e: PointerEvent) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d0 = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.clientX; p.y = e.clientY;
        const [c, d] = [...pts.values()];
        const d1 = Math.hypot(c.x - d.x, c.y - d.y);
        if (pd) setZoom((z) => Math.min(4, Math.max(0.6, z * (d1 / pd)))); pd = d1 || d0;
        return;
      }
      p.x = e.clientX; p.y = e.clientY;
      setYaw((v) => ((v - dx * 0.6) % 360 + 360) % 360);
      setPitch((v) => Math.max(-10, Math.min(50, v + dy * 0.25)));
    };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); pd = 0; };
    const wh = (e: WheelEvent) => { e.preventDefault(); setZoom((z) => Math.min(4, Math.max(0.6, z * (e.deltaY < 0 ? 1.1 : 0.91)))); };
    const c = renderer.domElement;
    c.addEventListener('pointerdown', dn); c.addEventListener('pointermove', mv); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', wh, { passive: false });
    api.current = { ready: true, refresh: () => undefined };
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      c.removeEventListener('pointerdown', dn); c.removeEventListener('pointermove', mv); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up);
      c.removeEventListener('wheel', wh);
      scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
      scene2.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
      heads.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  const chip = (on: boolean) => ({
    padding: '6px 10px', borderRadius: 10, border: '1px solid #8a7f9a', background: on ? '#3a3350' : '#fff', color: on ? '#fff' : '#3a3350', fontSize: 13, lineHeight: 1.1,
  });
  const row = { display: 'flex', flexWrap: 'wrap' as const, gap: 6, alignItems: 'center', marginBottom: 6 };
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: '#f4f0f8', color: '#3a3350', fontFamily: 'system-ui, sans-serif' }}>
      <div ref={host} data-testid="member3d-canvas" style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <div style={{ position: 'absolute', left: 8, top: 6, fontSize: 11, opacity: 0.75, pointerEvents: 'none' }}>
          {cmp ? '左: 新しい3D　右: 今のwalker.glb' : '新しい3D'} · {info}
        </div>
      </div>
      <div style={{ padding: '8px 12px 12px', background: '#fff', borderTop: '1px solid #d8d0e4', maxHeight: '44vh', overflowY: 'auto' }}>
        <div style={row}>
          <button style={chip(view === 'orbit')} onClick={() => setView('orbit')}>まわす</button>
          <button style={chip(view === 'walk')} onClick={() => setView('walk')}>うしろから歩く</button>
          <button style={chip(cmp)} onClick={() => setCmp(!cmp)}>今のwalkerと並べる</button>
          <button style={chip(lod)} onClick={() => setLod(!lod)}>{lod ? '軽い版 5k' : '主役版 16k'}</button>
        </div>
        {view === 'orbit' && (
          <div style={row}>
            {[0, 45, 90, 180, 270].map((a) => <button key={a} style={chip(Math.round(yaw) === a)} onClick={() => setYaw(a)}>{a}度</button>)}
            <button style={chip(zoom > 1.8)} onClick={() => setZoom(zoom > 1.8 ? 1 : 2.6)}>顔のアップ</button>
            <input aria-label="向き" type="range" min={0} max={359} value={Math.round(yaw)} onChange={(e) => setYaw(Number(e.target.value))} style={{ flex: 1, minWidth: 90 }} />
          </div>
        )}
        <div style={row}>
          <span style={{ fontSize: 12 }}>うごき</span>
          {CLIPS.map(([k, n]) => <button key={k} style={chip(clip === k)} onClick={() => setClip(k)}>{n}</button>)}
        </div>
        <div style={row}>
          <span style={{ fontSize: 12 }}>ローブの色</span>
          {ROBES.map((r, i) => <button key={r.name} style={chip(robe === i)} onClick={() => setRobe(i)}>{r.name}</button>)}
        </div>
        <div style={row}>
          <span style={{ fontSize: 12 }}>はだ</span>
          {SKINS.map((r, i) => <button key={r.name} style={chip(skin === i)} onClick={() => setSkin(i)}>{r.name}</button>)}
        </div>
        <div style={row}>
          <span style={{ fontSize: 12 }}>耳</span>
          {EAR_KINDS.map((k) => <button key={k} style={chip(ear === k)} onClick={() => setEar(k)}>{EAR_LABEL[k]}</button>)}
          <span style={{ fontSize: 12, marginLeft: 6 }}>毛色</span>
          {FURS.map((f, i) => <button key={f.name} style={chip(fur === i)} onClick={() => setFur(i)}>{f.name}</button>)}
        </div>
        <div style={row}>
          <span style={{ fontSize: 12 }}>顔</span>
          <button style={chip(decal)} onClick={() => setDecal(!decal)}>{decal ? '顔の絵あり' : '顔の絵なし'}</button>
          <button style={chip(dmode === 'turn')} onClick={() => setDmode('turn')}>カメラに向ける</button>
          <button style={chip(dmode === 'fixed')} onClick={() => setDmode('fixed')}>正面に貼る</button>
        </div>
        <div style={row}>
          <span style={{ fontSize: 12 }}>表情</span>
          {FSTATES.map(([k, n]) => <button key={k} style={chip(fstate === k)} onClick={() => setFstate(k)}>{n}</button>)}
        </div>
      </div>
    </div>
  );
}
