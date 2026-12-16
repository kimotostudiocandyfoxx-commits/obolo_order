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
const CLIPS: [string, string][] = [['none', '動かない(今の揺れ)'], ['idle', 'たちどまり'], ['walk', 'あるく'], ['run', 'はしる'], ['wave', '手をふる'], ['cheer', 'ばんざい']];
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
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return {
    tex,
    apply(k: { dh: number; sk: number; vk: number }, sm: number[] = [1, 1, 1]) {
      for (let i = 0; i < w * h; i++) {
        const m = mask[i];
        const o = i * 4;
        const sk2 = skin[i];
        if (sk2 > 0.01 && (sm[0] !== 1 || sm[1] !== 1 || sm[2] !== 1)) {
          for (let c = 0; c < 3; c++) out.data[o + c] = Math.min(255, src.data[o + c] * (1 + (sm[c] - 1) * sk2));
          out.data[o + 3] = 255;
          continue;
        }
        if (m < 0.01 || k.dh === 0 && k.sk === 1 && k.vk === 1) {
          out.data[o] = src.data[o]; out.data[o + 1] = src.data[o + 1]; out.data[o + 2] = src.data[o + 2]; out.data[o + 3] = 255;
          continue;
        }
        const [hh, s, v] = rgb2hsv(src.data[o] / 255, src.data[o + 1] / 255, src.data[o + 2] / 255);
        const [r, g, b] = hsv2rgb((hh + k.dh + 360) % 360, Math.min(1, s * k.sk), Math.min(1, v * k.vk));
        out.data[o] = (src.data[o] / 255 * (1 - m) + r * m) * 255;
        out.data[o + 1] = (src.data[o + 1] / 255 * (1 - m) + g * m) * 255;
        out.data[o + 2] = (src.data[o + 2] / 255 * (1 - m) + b * m) * 255;
        out.data[o + 3] = 255;
      }
      x.putImageData(out, 0, 0);
      tex.needsUpdate = true;
    },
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
  const [clip, setClip] = useState(P.current.get('clip') ?? 'none');
  const [info, setInfo] = useState('');
  // live values for the render loop
  const S = useRef({ yaw, pitch, zoom, lod, robe, skin, ear, fur, decal, dmode, view, cmp, clip });
  S.current = { yaw, pitch, zoom, lod, robe, skin, ear, fur, decal, dmode, view, cmp, clip };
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
    const texLoader = new THREE.TextureLoader();
    const faceTex: Record<string, THREE.Texture> = {};
    for (const v of ['front', 'q3', 'side']) {
      const t = texLoader.load(`/rig/member-43d/faces/p1-${v}.webp`);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      faceTex[v] = t;
    }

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
    const decalMat = new THREE.MeshBasicMaterial({ map: faceTex.front, transparent: true, alphaTest: 0.03, depthWrite: false, side: THREE.DoubleSide });
    const decalPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), decalMat);
    decalGroup.add(decalPlane);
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
        mm.material = new THREE.MeshBasicMaterial({ map: tinter.tex });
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
        mixer.update(Math.min(0.1, t - lastT > 0 ? t - lastT : 0.016));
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
          // face decal: 'turn' keeps the plane facing the camera round the head (up to 75 deg); 'fixed' stays on the front
          const a = walk ? Math.PI : Math.atan2(cam.position.x, cam.position.z);
          const ad = Math.abs(THREE.MathUtils.radToDeg(a));
          const key = ad < 24 ? 'front' : ad < 62 ? 'q3' : 'side';
          const tex = faceTex[key];
          if (decalMat.map !== tex) { decalMat.map = tex; decalMat.needsUpdate = true; }
          const sgn = a >= 0 ? 1 : -1;
          // painted q3/side faces look to the viewer's right; mirror them for the other side
          decalPlane.scale.x = (key === 'front' ? 1 : -sgn) * Math.abs(decalPlane.scale.x);
          const img = tex.image as { width: number; height: number } | undefined;
          const ratio = img ? img.width / img.height : 1.08;
          const faceH = 0.118;
          decalPlane.scale.set((key === 'front' ? 1 : -sgn) * faceH * ratio * (key === 'front' ? 1 : key === 'q3' ? 0.96 : 0.9), faceH, 1);
          decalGroup.position.copy(state.head);
          const clampA = Math.max(-1.3, Math.min(1.3, a));
          decalGroup.rotation.y = s.dmode === 'turn' ? clampA : 0;
          decalPlane.position.set(0, 0, 0.056 + 0.003);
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
      Object.values(faceTex).forEach((t) => t.dispose());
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
      </div>
    </div>
  );
}
