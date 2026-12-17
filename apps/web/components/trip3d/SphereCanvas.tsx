'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BEND, bendCompile } from '@/lib/trip3d/bend';
import { bendPoint } from '@/lib/trip3d/lens';
import { BL_ABSORB, BL_BACK, BL_OUT, FINALE_BURST, type TripInput } from '@/lib/trip3d/engine';
import { stepSphere, visitSphereLandmarks, type SphereTripState } from '@/lib/trip3d/engineSphere';
import { CameraFollow } from '@/lib/trip3d/follow';
import type { AvatarProvider } from '@/lib/trip3d/avatar';
import { createSpriteAvatarProvider, drawTag } from './spriteAvatar';
import { createMini3dProvider } from './mini3dAvatar';
import { terrainGLSL } from '@/lib/trip3d/world/terrain';
import { cardMaterial, makeBirdTex, makeBlobTex, makeMistTex, makePetalTex, makeSwirlSky } from '@/lib/trip3d/ambient';
import { PAINT, TERR, terrainGroundCompile, makeRadialAlpha, makeStoneTile, groundCompile, inkHullMaterial, makeCloudSea, makeCrownStrokes, makeKuwahara, makeSkyDome, makeStrokeAtlas, paintCompile, strokeMaterial } from '@/lib/trip3d/paint';
import { CANOPY_TOP, flyToIsland, inSky } from '@/lib/trip3d/engineSphere';
/** ?look=all|a|b|c|d: which painterly layers are on (default all) */
const lookHas = (k: string) => { try { const l = new URLSearchParams(window.location.search).get('look') ?? 'all'; return l === 'all' || l === k; } catch { return false; } };
import { MIX_ORDER, g3dNear, treeLook, type TreeLook } from '@/lib/trip3d/treeStyle';
import { PaintedGrove } from './PaintedGrove';
import { CategoryTrees, type TreeApi } from './CategoryTrees';
import { arcDist, localYaw, offsetDir, sphereCreatureAt, toLocal, type SphereCreature as Creature, type SphereDecor as Decor } from '@/lib/trip3d/world';
import { HOME_CARD, LENS_FLIGHT_MAX, type TripSkin } from '@/lib/trip3d/skins';

/**
 * The trip's 3D view (client 2026-12-16; design/spec/trip-engine.md). Loaded only on the trip route (dynamic import)
 * and fully disposed when you leave. Everything is a painted picture in a real 3D space: unlit MeshBasicMaterial,
 * sRGB textures, no tone mapping (`flat`), output encoded once — the paintings' own colours, never darker.
 * One loop: this canvas's useFrame steps the shared engine and then draws.
 */

export type TripView = {
  /** screen-space pick: the item under a tap, if any */
  pick: (clientX: number, clientY: number) => number | null;
  /** where your figure is on screen (for steering toward the finger) */
  anchor: () => { x: number; y: number };
  fps: () => number;
  /** is the tap on My Tree (the home object)? tap = open the profile */
  pickHome?: (clientX: number, clientY: number) => boolean;
  /** a tap on a category tree (its uid) */
  pickTree?: (clientX: number, clientY: number) => number | null;
  /** a tap on a sky island (its index) */
  pickIsland?: (clientX: number, clientY: number) => number | null;
  /** render stats for the ?debug=1 readout (device pixel ratio chosen, draw calls, triangles, adaptive detail step) */
  stats?: () => { dpr: number; calls: number; tris: number; detail: number };
  /** the lowest half-second fps so far (for the debug readout) */
  fpsMin: () => number;
};

type Tex = Record<string, THREE.Texture | undefined>;

/** load pictures without suspending; a missing one (art still painting) just isn't drawn */
function useTextures(urls: string[], aniso: number): Tex {
  const [tex, setTex] = useState<Tex>({});
  const key = urls.join('|');
  useEffect(() => {
    let live = true;
    const loader = new THREE.TextureLoader();
    const got: Tex = {};
    for (const u of urls)
      loader.load(
        u,
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = aniso;
          got[u] = t;
          if (live) setTex((p) => ({ ...p, [u]: t }));
          else t.dispose();
        },
        undefined,
        () => undefined,
      );
    return () => {
      live = false;
      for (const t of Object.values(got)) t?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, aniso]);
  return tex;
}

/** a soft painted dab (for the ink trail, motes and Bluena's swirl) — one small canvas, made once */
function makeDab(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rnd = r(11);
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * 14;
    const x = 64 + Math.cos(a) * d * 2;
    const y = 64 + Math.sin(a) * d * 2;
    const rr = 18 + rnd() * 20;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.4)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rr, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** the shared planet bend (lib/trip3d/bend.ts): every world material wraps onto the tiny-planet sphere under the player */
const bendPatch = bendCompile;
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const SWIRL_INK = ['#2d3a8c', '#4a63b8', '#1d2358', '#6b86d0', '#c0453a'];

/** giant 3D trees: load each GLB once (geometry in world-unit-height space + its painted texture) for instancing */
type ModelPart = { geo: THREE.BufferGeometry; map: THREE.Texture | null };
function useModels(urls: string[], skip: (i: number) => boolean): (ModelPart | null)[] {
  const [parts, setParts] = useState<(ModelPart | null)[]>([]);
  const key = urls.join('|');
  useEffect(() => {
    let live = true;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const got: (ModelPart | null)[] = urls.map(() => null);
    urls.forEach((u, i) => {
      if (skip(i)) return;
      loader.load(
        u,
        (g) => {
          let mesh: THREE.Mesh | null = null;
          g.scene.updateMatrixWorld(true);
          g.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
          if (!mesh) return;
          const m = mesh as THREE.Mesh;
          const geo = m.geometry.clone();
          geo.applyMatrix4(m.matrixWorld);
          const map = ((m.material as THREE.MeshStandardMaterial).map ?? null) as THREE.Texture | null;
          if (map) map.colorSpace = THREE.SRGBColorSpace;
          got[i] = { geo, map: map ? regrade(map) : null };
          if (live) setParts(got.slice());
        },
        undefined,
        (e) => console.warn('trip model failed', u, String(e)),
      );
    });
    return () => {
      live = false;
      for (const p of got) { p?.geo.dispose(); p?.map?.dispose(); }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return parts;
}

/**
 * Regrade a tree's painted texture once at load: the generated models came out yellow-olive; lean the yellows toward leaf green,
 * deepen them a little and keep the browns (trunks) and the golden lantern highlights.
 */
function regrade(map: THREE.Texture): THREE.Texture {
  const img = map.image as CanvasImageSource & { width: number; height: number };
  if (!img || !img.width) return map;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, dl = mx - mn;
    if (dl < 0.04) continue;
    const sat = l > 0.5 ? dl / (2 - mx - mn) : dl / (mx + mn);
    let h = mx === r ? ((gg - b) / dl) % 6 : mx === gg ? (b - r) / dl + 2 : (r - gg) / dl + 4;
    h = (h * 60 + 360) % 360;
    // yellow-olive (45..80°) → leaf green (85..125°); browns (<40°) and bright lantern gold (high lightness) stay
    if (h > 42 && h < 82 && l < 0.74) {
      h = 82 + ((h - 42) / 40) * 40;
      const s2 = Math.min(1, sat * 0.92), l2 = l * 0.8;
      const cc = (1 - Math.abs(2 * l2 - 1)) * s2, x = cc * (1 - Math.abs(((h / 60) % 2) - 1)), m = l2 - cc / 2;
      const [rr, g2, bb] = h < 60 ? [cc, x, 0] : h < 120 ? [x, cc, 0] : [0, cc, x];
      px[i] = (rr + m) * 255; px[i + 1] = (g2 + m) * 255; px[i + 2] = (bb + m) * 255;
    }
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = map.flipY;
  t.anisotropy = 4;
  map.dispose();
  return t;
}

/** the forest floor, painted in code (brush dabs of moss, leaves and small flowers): one small canvas, mirrored-repeated so it has no seams */
function makeGround(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let seed = 5;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#3c5c24';
  g.fillRect(0, 0, S, S);
  const greens = ['#2f4d1d', '#456a2a', '#587a30', '#6f8f3a', '#4b6b2c', '#8aa043', '#35581f', '#7a6a34'];
  for (let i = 0; i < 90; i++) {
    const x = r() * S, y = r() * S, rad = 30 + r() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, greens[Math.floor(r() * greens.length)] + 'aa');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 1800; i++) {
    g.save();
    g.translate(r() * S, r() * S);
    g.rotate(r() * Math.PI * 2);
    g.fillStyle = greens[Math.floor(r() * greens.length)] + (r() < 0.5 ? 'cc' : '88');
    g.beginPath();
    g.ellipse(0, 0, 3 + r() * 9, 1.2 + r() * 2.6, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const fl = ['#f4e9c0', '#e9a7b8', '#f1c85a', '#b9c9f0'];
  for (let i = 0; i < 70; i++) {
    g.fillStyle = fl[Math.floor(r() * fl.length)];
    g.beginPath();
    g.arc(r() * S, r() * S, 1.6 + r() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const HEART_SHAPE = (() => { const h = new THREE.Shape(); h.moveTo(0, -0.9); h.bezierCurveTo(-1.3, 0.1, -0.7, 1.0, 0, 0.35); h.bezierCurveTo(0.7, 1.0, 1.3, 0.1, 0, -0.9); return h; })();
/** ?cam=low|mid|high (garden): follow-camera tilt about 30 / 40 / 52 degrees behind and above the player */
const GARDEN_CAM = (() => {
  let c = '42';
  try { c = new URLSearchParams(window.location.search).get('cam') ?? '42'; } catch { /* ssr */ }
  const deg = c === 'low' ? 35 : c === 'high' ? 50 : c === 'mid' ? 42 : Math.min(60, Math.max(25, Number(c) || 42));
  const back = 11, up = back * Math.tan((deg * Math.PI) / 180);
  return { back, up, look: -up * 0.5 };
})();
const GROUND_SRC = '/lab/trip-jupiter/ground-a.webp';
const BARK_SRC = '/lab/trip-jupiter/home/home-bark.webp';
const TREE_HOME_SRC = '/lab/trip-jupiter/home/tree-home.webp';
const PLAZA_SRC = '/lab/trip-jupiter/home/home-tile.webp';
const NAMES = ['ミオ', 'ソラ', 'ハル', 'リン', 'カイ', 'ナギ', 'ユウ', 'レン'];
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const NSLOT_HI = 12; // the population rule: 6-12 live characters
const NSLOT_LO = 8;
/** ink outlines are drawn for the nearest trees only; impostor cards take over from the 3D models beyond this arc distance */
const HULL_MAX = 10;
const HULL_DIST = 80;
const IMPOSTOR_DIST = 88;

type Slot = { id: number | null; pos: THREE.Vector3; tagFor: string };

/** the cream ceramic-tray rim of a floating plate (radius R): a fat rounded lip, a darker inner edge line, the outer wall, leaf / heart motifs on top */
function TrayRim({ R, motifs }: { R: number; motifs: number }) {
  const unit = R / 36;
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.2, 0]} renderOrder={-3}>
        <torusGeometry args={[R + 0.4, 3.0 * Math.max(0.7, unit), 20, 200]} />
        <meshBasicMaterial color="#e6d4b0" onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendrimT'} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.6, 0]} renderOrder={-3}>
        <torusGeometry args={[R - 2.2, 0.45, 10, 200]} />
        <meshBasicMaterial color="#9a7a52" onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendrim2T'} />
      </mesh>
      <mesh position={[0, -4.6, 0]} renderOrder={-3}>
        <cylinderGeometry args={[R + 3, R + 0.4, 10, 200, 6, true]} />
        <meshBasicMaterial color="#d9c49b" side={THREE.DoubleSide} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendwallT'} />
      </mesh>
      {[0, 1].map((kind) => (
        <instancedMesh
          key={kind}
          args={[undefined, undefined, motifs]}
          renderOrder={-2}
          frustumCulled={false}
          ref={(im) => {
            if (!im) return;
            const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
            let n = 0;
            for (let i = 0; i < motifs; i++) {
              const heart = i % 8 === 3;
              if ((kind === 1) !== heart) continue;
              const a2 = (i / motifs) * Math.PI * 2 + 0.05;
              e.set(-Math.PI / 2, 0, -a2 + Math.PI / 2);
              q.setFromEuler(e);
              v.set(Math.cos(a2) * (R + 0.4), 4.25 * Math.max(0.8, unit), Math.sin(a2) * (R + 0.4));
              sc.set((heart ? 1.7 : 2.3) * Math.max(0.8, unit), (heart ? 1.7 : 1.0) * Math.max(0.8, unit), 1);
              mm.compose(v, q, sc);
              im.setMatrixAt(n++, mm);
            }
            im.count = n;
            im.instanceMatrix.needsUpdate = true;
          }}
        >
          {kind ? <shapeGeometry args={[HEART_SHAPE]} /> : <circleGeometry args={[1, 14]} />}
          <meshBasicMaterial color={kind ? '#d98a8a' : '#86a85a'} side={THREE.DoubleSide} onBeforeCompile={bendPatch} customProgramCacheKey={() => (kind ? 'bendheartT' : 'bendleafT')} />
        </instancedMesh>
      ))}
    </>
  );
}

function World({ skin, st, inp, works, robe, mini, lo, calm, onView, avatars, treeApi }: { skin: TripSkin; st: SphereTripState; inp: { current: TripInput }; works: string[]; robe: string; mini: number; lo: boolean; calm: boolean; onView: (v: TripView) => void; avatars?: AvatarProvider; treeApi?: React.MutableRefObject<TreeApi | null> }) {
  const { camera, gl, size, scene } = useThree();
  const setDpr = useThree((s) => s.setDpr);
  const dprRef = useRef({ v: 0, acc: 0, n: 0 });
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const art = lo ? { ...skin.art, bands: [] } : skin.art;
  const lens = { fisheye: Math.min(LENS_FLIGHT_MAX, skin.lens.fisheye), curve: Math.min(LENS_FLIGHT_MAX, skin.lens.curve) };
  const FAR = lo ? 110 : skin.sphere!.view;
  // the planet is CLOSED: its radius is the world's (skin.sphere!.R); the bend wraps the local flat frame back onto exactly that sphere
  const R = skin.sphere!.R;
  useEffect(() => {
    BEND.radius.value = R;
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = 55 + lens.fisheye * 30;
    cam.updateProjectionMatrix();
  }, [camera, R, lens.fisheye]);
  // a lighter trip keeps fewer cells alive (constant cost either way)
  useEffect(() => {
    st.world.cfg.view = lo ? 110 : skin.sphere!.view;
    st.world.invalidate();
  }, [st, lo, skin]);

  const cards = art.cards ?? [];
  const mn = art.minis;
  const miniUrls = useMemo(() => {
    if (!mn) return [] as string[];
    const out: string[] = [];
    for (let n = 1; n <= 8; n++) out.push(`${mn.back}${n}.webp`, `${mn.side}${n}.webp`, `${mn.front}${n}.webp`);
    return out;
  }, [mn]);
  const brushSrc = '/brushui/trail-0.webp';
  const urls = useMemo(
    () => [art.backdrop, art.homeBackdrop, PLAZA_SRC, TREE_HOME_SRC, BARK_SRC, ...(art.skyCards ?? []).map((c) => c.src), ...cards.filter((c) => !(lo && c.opacity)).map((c) => c.src), ...miniUrls, art.wings?.atlas, art.frame, brushSrc, GROUND_SRC, '/ui/bluena/orb-closed.webp', '/ui/bluena/orb-open.webp', ...works].filter(Boolean) as string[],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [skin, robe, mini, lo, works.join('|')],
  );
  const tex = useTextures(urls, aniso);
  const models = useModels(art.models ?? [], (i) => lo && i === 0 && (art.models?.length ?? 0) > 2);
  // the forest floor: the painted tile if it is there, else the one drawn in code; repeated (mirrored) every 32 units
  const GROUND_TILE = 32;
  const groundPainted = tex[GROUND_SRC];
  const groundCode = useMemo(() => makeGround(), []);
  const ground = useMemo(() => {
    const g = groundPainted ?? groundCode;
    g.wrapS = g.wrapT = THREE.RepeatWrapping;
    const n = ((FAR + 60) * 2) / GROUND_TILE;
    g.repeat.set(n, n);
    g.needsUpdate = true;
    return g;
  }, [groundPainted, groundCode, FAR]);
  useEffect(() => () => groundCode.dispose(), [groundCode]);
  const dab = useMemo(() => makeDab(), []);
  useEffect(() => () => dab.dispose(), [dab]);

  // the painted sky: fog and page colour are the painting's haze; the finale fades them to a warm dusk
  const colA = useMemo(() => new THREE.Color(skin.fog), [skin]);
  const colB = useMemo(() => new THREE.Color(skin.finaleSky), [skin]);
  const colS = useMemo(() => new THREE.Color(skin.sky), [skin]);
  const hazeTree = useMemo(() => new THREE.Color("#6f8c80"), [skin]);
  const colTmp = useMemo(() => new THREE.Color(), []);
  useEffect(() => {
    scene.fog = new THREE.Fog(skin.fog, FAR * 0.9, FAR * 1.6);
    scene.background = new THREE.Color(skin.sky);
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [scene, skin, FAR]);

  // the avatars come from a provider (lib/trip3d/avatar.ts): today the 2D sprite placeholder, later the shared 3D mini
  const texRef = useRef(tex);
  texRef.current = tex;
  const provider = useMemo<AvatarProvider>(() => {
    const base = avatars ?? createSpriteAvatarProvider(mn ?? { back: '', side: '', front: '' }, (u) => texRef.current[u]);
    let on = false;
    try { on = new URLSearchParams(window.location.search).get('avatar') === '3d'; } catch { /* ssr */ }
    return on ? createMini3dProvider(base) : base;
  }, [avatars, mn]);
  const player = useMemo(() => provider.createPlayer({ who: mini, robe }), [provider, mini, robe]);
  useEffect(() => () => player.dispose(), [player]);
  const creatureAv = useMemo(() => Array.from({ length: 24 }, () => provider.createCreature()), [provider]);
  useEffect(() => () => { creatureAv.forEach((c) => c.dispose()); if (!avatars) provider.dispose(); }, [creatureAv, provider, avatars]);

  const NS = lo ? NSLOT_LO : NSLOT_HI;
  const me = useRef<THREE.Group>(null);
  const swirlBrush = useRef<THREE.InstancedMesh>(null);
  const burst = useRef<THREE.InstancedMesh>(null);
  const bl = useRef<THREE.Group>(null);
  const blOpen = useRef<THREE.Mesh>(null);
  const blClosed = useRef<THREE.Mesh>(null);
  const trail = useRef<THREE.InstancedMesh>(null);
  const motes = useRef<THREE.InstancedMesh>(null);
  const petals = useRef<THREE.InstancedMesh>(null);
  const birds = useRef<THREE.InstancedMesh>(null);
  const mist = useRef<THREE.InstancedMesh>(null);
  const swirl = useRef<THREE.Mesh>(null);
  // My Tree as a painted illustration (R108 feedback: the 3D model looks cheap up close): two crossed world-fixed planes
  const homeCardOn = useMemo(() => { try { return !!skin.sphere?.simple && (treeLook() === 'card' || treeLook() === 'mix' || treeLook() === 'splat' || treeLook() === 'g3d'); } catch { return false; } }, [skin]);
  const homeCard = useMemo(() => {
    if (!homeCardOn) return null;
    const splat = treeLook() === 'splat';
    const g = new THREE.PlaneGeometry(splat ? 1 : 2 / 3, 1);
    g.translate(0, 0.5, 0);
    g.setAttribute('aHue', new THREE.InstancedBufferAttribute(new Float32Array(2), 1));
    g.setAttribute('aGrow', new THREE.InstancedBufferAttribute(new Float32Array([1, 1]), 1));
    g.setAttribute('aHide', new THREE.InstancedBufferAttribute(new Float32Array(2), 1));
    return { geo: g, mat: cardMaterial(splat ? '/lab/trip-jupiter/trees/splat-a.webp' : '/lab/trip-jupiter/trees/home-a.webp', new THREE.Color(skin.fog), 150, 260) };
  }, [homeCardOn, skin.fog]);
  const homeCardRef = useRef<THREE.InstancedMesh>(null);
  const homeSplat = useMemo(() => treeLook() === 'splat', []);
  const g3dHome = useMemo(() => treeLook() === 'g3d', []);
  const wcHome = useMemo(() => { const l = treeLook(); return !!skin.sphere?.simple && (l === 'petal' || l === 'dab' || l === 'hybrid'); }, [skin]);
  const brushFx = useMemo(() => {
    let look = 'all';
    try { look = new URLSearchParams(window.location.search).get('look') ?? 'all'; } catch { /* ssr */ }
    return !!skin.sphere?.simple && (look === 'all' || look === 'd');
  }, [skin]);
  const fx = useMemo(() => (brushFx ? { petal: makePetalTex(), bird: makeBirdTex(), mist: makeMistTex(), sky: makeSwirlSky() } : null), [brushFx]);
  useEffect(() => () => { fx?.petal.dispose(); fx?.bird.dispose(); fx?.mist.dispose(); fx?.sky.dispose(); }, [fx]);
  const decorRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const slotG = useRef<(THREE.Group | null)[]>([]);
  const slotStory = useRef<(THREE.Group | null)[]>([]);
  const slotArt = useRef<(THREE.Mesh | null)[]>([]);
  const slotWL = useRef<(THREE.Mesh | null)[]>([]);
  const slotWR = useRef<(THREE.Mesh | null)[]>([]);
  const farTree = useRef<THREE.InstancedMesh>(null);
  const modelRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const hullRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const inkHull = useMemo(() => inkHullMaterial(), []);
  useEffect(() => () => inkHull.dispose(), [inkHull]);
  // foliage switches (lab ?foliage=): a = brush-stroke crowns (the model's baked crown is cut away and replaced), c = giant trunks, b = painterly pass (see PostPass)
  const foliage = skin.foliage ?? '';
  const useA = foliage.includes('a');
  const strokeAtlas = useMemo(() => (useA ? makeStrokeAtlas() : null), [useA]);
  const strokeGeo = useMemo(() => (useA ? { near: makeCrownStrokes(lo ? 200 : 420, 11, 0.1), far: makeCrownStrokes(300, 23, 0.13) } : null), [useA, lo]);
  const strokeMat = useMemo(() => (strokeAtlas ? strokeMaterial(strokeAtlas, new THREE.Color(skin.fog), FAR * 0.9, FAR * 1.6, skin.homeLook ? ['#2f5a3a', '#7da23f', '#e0c85a', '#58a07a'] : ['#2f5a26', '#5f9034', '#9bb844', '#3f8458']) : null), [strokeAtlas, skin.fog, FAR]);
  useEffect(() => () => { strokeAtlas?.dispose(); strokeGeo?.near.dispose(); strokeGeo?.far.dispose(); strokeMat?.dispose(); }, [strokeAtlas, strokeGeo, strokeMat]);
  const coreRef = useRef<THREE.InstancedMesh>(null);
  // the crown's core: an ellipsoid shaded from a shadowed teal-green underside to a sunlit golden-green top (the shade between the strokes)
  const coreGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(1, 14, 10);
    const n = g.attributes.normal as THREE.BufferAttribute;
    const cols = new Float32Array(n.count * 3);
    const lo = new THREE.Color(skin.homeLook ? '#2c4a3c' : '#2f4f2a');
    const hi = new THREE.Color(skin.homeLook ? '#8a8f3e' : '#5a8a35');
    const c = new THREE.Color();
    for (let i = 0; i < n.count; i++) {
      c.copy(lo).lerp(hi, Math.pow(n.getY(i) * 0.5 + 0.5, 1.2));
      cols.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }, [skin.homeLook]);
  useEffect(() => () => coreGeo.dispose(), [coreGeo]);
  const strokeNear = useRef<THREE.InstancedMesh>(null);
  // finer layers over My Tree's near crown (small + tiny strokes, many): the same instance matrices as the near mesh
  const fineGeos = useMemo(() => (useA && skin.sphere?.simple ? (lo ? [[360, 0.052, 51], [620, 0.03, 53]] : [[700, 0.05, 51], [1200, 0.03, 53], [1900, 0.017, 57]]).map(([n, sz, sd]) => makeCrownStrokes(n, sd, sz)) : []), [useA, lo, skin]);
  const fineRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const strokeFar = useRef<THREE.InstancedMesh>(null);
  const STROKE_NEAR_MAX = 24;
  const STROKE_FAR_MAX = 60;
  const groundRef = useRef<THREE.Mesh>(null);
  const terrainCfg = skin.sphere!.terrain;
  const terrainCompile = useMemo(() => (terrainCfg ? terrainGroundCompile(terrainGLSL(terrainCfg)) : null), [terrainCfg]);
  // the home's plaza: a disc of stone tile round My Tree's foot (the painted tile if it is there, else one drawn in code), fading into the moss
  const plazaRef = useRef<THREE.Group>(null);
  const panelRef = useRef<THREE.Group>(null);
  const skyRefs = useRef<(THREE.Mesh | null)[]>([]);
  const farCard = useRef<THREE.InstancedMesh>(null);
  const cardGeo = useMemo(() => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); return g; }, []);
  useEffect(() => () => cardGeo.dispose(), [cardGeo]);
  const plazaCode = useMemo(() => (skin.homeLook ? makeStoneTile() : null), [skin.homeLook]);
  const plazaAlpha = useMemo(() => (skin.homeLook ? makeRadialAlpha() : null), [skin.homeLook]);
  useEffect(() => () => { plazaCode?.dispose(); plazaAlpha?.dispose(); }, [plazaCode, plazaAlpha]);
  const GARDEN = skin.sphere?.garden ?? 0;
  const ISLANDS = useMemo(() => skin.sphere?.islands ?? [], [skin]);
  const GATE_A = 0.9; // the gate's place on the rim (plate-local angle)
  const PLAZA_R = GARDEN ? GARDEN + 1 : skin.sphere!.simple ? 44 : 100;
  const PLAZA_TILE = skin.sphere!.simple ? 7.5 : 15;
  const plazaMap = useMemo(() => {
    const t = tex[PLAZA_SRC] ?? plazaCode;
    if (!t) return null;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set((PLAZA_R * 2) / PLAZA_TILE, (PLAZA_R * 2) / PLAZA_TILE);
    t.needsUpdate = true;
    return t;
  }, [tex, plazaCode]);
  // the garden's floor: the painted forest-floor grass, repeated over the plate
  const gardenMap = useMemo(() => {
    if (!GARDEN || !groundPainted) return null;
    const t = groundPainted.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set((GARDEN * 2 + 2) / 14, (GARDEN * 2 + 2) / 14);
    t.needsUpdate = true;
    return t;
  }, [GARDEN, groundPainted]);
  const islandMaps = useMemo(() => ISLANDS.map((isl) => {
    if (!groundPainted) return null;
    const t = groundPainted.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set((isl.r * 2 + 2) / 14, (isl.r * 2 + 2) / 14);
    t.needsUpdate = true;
    return t;
  }), [ISLANDS, groundPainted]);
  const shafts = useRef<THREE.InstancedMesh>(null);
  const haze = useRef<THREE.Mesh>(null);
  const hazeTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.14, 'rgba(255,255,255,0.4)');
    gr.addColorStop(0.32, 'rgba(255,255,255,0.85)');
    gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => hazeTex.dispose(), [hazeTex]);
  // the sky world: a gradient dome, two painted cloud-sea layers (above My Tree's crown), tags over landmarks and islands
  const skyCfg = skin.sphere!.sky;
  const dome = useMemo(() => makeSkyDome(), []);
  useEffect(() => () => dome.dispose(), [dome]);
  const cloudTexs = useMemo(() => [makeCloudSea(3), makeCloudSea(8)], []);
  const gardenSea = useRef<THREE.Mesh>(null);
  const islandRefs = useRef<(THREE.Group | null)[]>([]);
  const stonesRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => () => cloudTexs.forEach((t) => t.dispose()), [cloudTexs]);
  const seaRefs = useRef<(THREE.Mesh | null)[]>([]);
  const NTAG = 10;
  const tagMesh = useRef<(THREE.Mesh | null)[]>([]);
  const tagTex = useMemo(() => Array.from({ length: NTAG }, () => { const c = document.createElement('canvas'); c.width = 256; c.height = 80; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }), []);
  const tagTxt = useRef<string[]>([]);
  useEffect(() => () => tagTex.forEach((t) => t.dispose()), [tagTex]);
  const cSkyLow = useMemo(() => new THREE.Color(), []);
  const cSkyMid = useMemo(() => new THREE.Color(), []);
  const cSkyTop = useMemo(() => new THREE.Color(), []);
  const SKY_FOG = useMemo(() => new THREE.Color('#dcebf2'), []);
  const SKY_BG = useMemo(() => new THREE.Color('#8fc2ee'), []);
  const SKY_TOP = useMemo(() => new THREE.Color('#6fb0ea'), []);
  const HOME_MID = useMemo(() => new THREE.Color('#5a6aae'), []);
  const HOME_TOP = useMemo(() => new THREE.Color('#222d70'), []);
  const FOREST_TOP = useMemo(() => new THREE.Color('#e9d9a6'), []);
  const panoAlpha = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 128;
    const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#000');
    gr.addColorStop(0.28, '#fff');
    gr.addColorStop(0.7, '#fff');
    gr.addColorStop(1, '#000');
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  useEffect(() => () => panoAlpha.dispose(), [panoAlpha]);
  const pano = useRef<THREE.Mesh>(null);
  const panoMat = useRef<THREE.MeshBasicMaterial>(null);
  const absorbG = useRef<THREE.Group>(null);
  const absorbArt = useRef<THREE.Mesh>(null);
  const slots = useMemo<Slot[]>(() => Array.from({ length: 24 }, () => ({ id: null, pos: new THREE.Vector3(), tagFor: '' })), []);
  const atlasTex = art.wings ? tex[art.wings.atlas] : undefined;
  const wingTex = useMemo(() => {
    const at = atlasTex;
    if (!at || !art.wings) return null;
    const mk = (r: [number, number, number, number]) => {
      const t = at.clone();
      t.needsUpdate = true;
      t.repeat.set(r[2] / at.image.width, r[3] / at.image.height);
      t.offset.set(r[0] / at.image.width, 1 - (r[1] + r[3]) / at.image.height);
      return t;
    };
    return { l: mk(art.wings.left), r: mk(art.wings.right), wl: art.wings.left, wr: art.wings.right };
  }, [atlasTex, art.wings]); // eslint-disable-line react-hooks/exhaustive-deps
  const landscape = size.width > size.height * 1.15;
  PAINT.leafCut.value = skin.sphere?.simple && useA ? 1 : 0;
  {
    let pt = 'flow+impasto';
    try { pt = new URLSearchParams(window.location.search).get('paint') ?? pt; } catch { /* ssr */ }
    PAINT.flow.value = pt.includes('flow') ? 1 : 0;
    PAINT.imp.value = pt.includes('impasto') ? 1 : 0;
  }
  const gentle = skin.motion.ctl === 'c' || skin.motion.ctl === 'slow';
  const follow = useMemo(() => new CameraFollow({ back: skin.sphere?.garden ? GARDEN_CAM.back * (landscape ? 0.85 : 1) : landscape ? 4.8 : 6.4, up: skin.sphere?.garden ? GARDEN_CAM.up * (landscape ? 0.85 : 1) : landscape ? 1.6 : 2.0, lookAhead: skin.sphere?.garden ? 3 : 10, lookUp: landscape ? 0.6 : 1.1, yawRate: calm ? 2.2 : 3.2, posRate: calm ? 4 : 6, lookRate: calm ? 5 : 7, vertFollow: calm ? 0.85 : 0.95 }), [calm, landscape, skin.sphere?.garden]);
  const blPos = useMemo(() => new THREE.Vector3(), []);
  const trailPts = useMemo(() => Array.from({ length: 36 }, () => ({ p: new THREE.Vector3(), age: 9 })), []);
  const trailHead = useRef(0);
  const trailAcc = useRef(0);
  const fpsRef = useRef({ n: 0, t: 0, v: 0, min: 999 });
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3(), c: new THREE.Color(), v: new THREE.Vector3(), v2: new THREE.Vector3(), tl: { x: 0, z: 0, arc: 0 }, tl2: { x: 0, z: 0, arc: 0 }, e: new THREE.Euler(0, 0, 0, 'YXZ') }), []);
  const robeColour = useMemo(() => new THREE.Color(ROBE_HEX[robe] ?? '#c0453a'), [robe]);
  // pool capacities: cards by card index, models by model index (from the skin's decor specs)
  const caps = useMemo(() => {
    // alive cells ≈ the share of the planet within the view angle (+ margin)
    const w = skin.sphere!;
    const cells = Math.min(6 * w.N * w.N, Math.ceil(6 * w.N * w.N * ((1 - Math.cos((w.view + 60) / w.R)) / 2) * 1.3) + 8);
    const out: number[] = cards.map(() => 6);
    const mcap: number[] = (art.models ?? []).map(() => 6);
    for (const d of skin.sphere!.decor) {
      const n = Math.ceil(cells * d.p * (0.5 + d.max / 2) * 1.6) + 4;
      if (d.model != null) mcap[d.model] += n;
      else out[d.card] += n;
    }
    if (w.leaves) for (const c of w.leaves.cards) out[c] += 420;
    (art.impostors ?? []).forEach((cs, mi) => cs.forEach((c) => (out[c] += Math.ceil(mcap[mi] / cs.length) + 6)));
    return { cards: out.map((n) => n + 16), models: mcap.map((n) => n + 14) };
  }, [skin]); // eslint-disable-line react-hooks/exhaustive-deps
  const wFrame = art.frame ? tex[art.frame] : undefined;
  const absorbFrameTex = wFrame;

  useEffect(() => {
    onView({
      pick: (cx, cy) => {
        const rect = gl.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
        let best: number | null = null;
        let bd = 0.24;
        for (let i = 0; i < NS; i++) {
          const sl = slots[i];
          const g = slotG.current[i];
          if (sl.id == null || !g || !g.visible || st.world.taken.has(sl.id)) continue;
          const bp = bendPoint(0, 0, g.position.x, g.position.y, g.position.z, BEND.radius.value);
          const p = tmp.v.set(bp[0], bp[1], bp[2]).project(camera);
          if (p.z > 1) continue;
          const d = Math.hypot((p.x - ndc.x) * (rect.width / rect.height), p.y - ndc.y);
          if (d < bd) (bd = d), (best = sl.id);
        }
        return best;
      },
      anchor: () => {
        const rect = gl.domElement.getBoundingClientRect();
        const p = tmp.p.set(0, st.y + 0.7, 0).project(camera);
        return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
      },
      pickHome: (cx, cy) => {
        const rect = gl.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
        const home = st.world.home();
        const L = toLocal(st.frame, home.dir, st.world.R, tmp.tl);
        // the trunk's mid-height, and a generous radius round it
        const bp = bendPoint(0, 0, L.x, home.h * 0.35, L.z, BEND.radius.value);
        const p = tmp.v.set(bp[0], bp[1], bp[2]).project(camera);
        if (p.z > 1) return false;
        return Math.hypot((p.x - ndc.x) * (rect.width / rect.height), p.y - ndc.y) < 0.28;
      },
      pickTree: (cx3, cy3) => treeApi?.current?.pickTree(cx3, cy3) ?? null,
      pickIsland: (cx2, cy2) => {
        const wd = st.world;
        if (!wd.islands.length || st.y < (skyCfg?.cloud[0] ?? 1e9) - 20) return null;
        const rect = gl.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((cx2 - rect.left) / rect.width) * 2 - 1, -((cy2 - rect.top) / rect.height) * 2 + 1);
        const cam = camera as THREE.PerspectiveCamera;
        const th = Math.tan((cam.fov * Math.PI) / 360);
        let best: number | null = null;
        let bd = 1e9;
        for (const isl of wd.islands) {
          const L = toLocal(st.frame, isl.dir, wd.R, tmp.tl);
          const bp = bendPoint(0, 0, L.x, isl.y, L.z, BEND.radius.value);
          const p = tmp.v.set(bp[0], bp[1], bp[2]).project(camera);
          if (p.z > 1) continue;
          const d3 = Math.hypot(L.x - camera.position.x, isl.y - camera.position.y, L.z - camera.position.z);
          const rN = Math.max(0.16, (isl.scale * 3.6) / (Math.max(10, d3) * th));
          const d = Math.hypot((p.x - ndc.x) * (rect.width / rect.height), p.y - ndc.y);
          if (d < rN && d < bd) (bd = d), (best = isl.i);
        }
        return best;
      },
      stats: () => ({ detail: detail.current, dpr: dprRef.current.v, calls: gl.info.render.calls, tris: gl.info.render.triangles }),
      fps: () => fpsRef.current.v,
      fpsMin: () => fpsRef.current.min,
    });
  }, [onView, gl, camera, st, tmp, slots, NS]);

  const bucket = useMemo(() => cards.map(() => [] as { d: Decor; dist: number; lx: number; lz: number }[]), [cards.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const mbucket = useMemo(() => (art.models ?? []).map(() => [] as { d: Decor; dist: number; lx: number; lz: number }[]), [art.models?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const near = useMemo(() => [] as Creature[], []);
  const cpos = useMemo(() => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0 }), []);
  const lines = useRef<THREE.InstancedMesh>(null);
  // My Tree's works: framed pictures hung round the home tree (it grows and is decorated with the member's works; tap = open the profile)
  const MYW = Math.min(8, works.length);
  const myG = useRef<(THREE.Group | null)[]>([]);
  const myArt = useRef<(THREE.Mesh | null)[]>([]);
  const chart = useRef({ tx: 0, tz: 0, th: 0 });
  const dashK = useRef(0);
  /** adaptive detail 0 (full) … 2 (lightest): lowered one step when the pixel ratio is already at its floor and frames are still slow */
  const detail = useRef(0);
  (window as unknown as { __tripDetail?: { current: number } }).__tripDetail = detail;

  useFrame((_state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const f = fpsRef.current;
    f.n++;
    f.t += rawDt;
    if (f.t > 0.5) {
      f.v = Math.round(f.n / f.t);
      f.min = Math.min(f.min, f.v);
      f.n = 0;
      f.t = 0;
    }
    // adaptive resolution (a big iPad screen must not blow the frame time): every second the pixel ratio follows the measured frame time,
    // starting from a pixel budget; ?q=lo halves the budget
    {
      const d = dprRef.current;
      if (d.v === 0) {
        const budget = lo ? 0.7e6 : 1.7e6;
        d.v = Math.max(0.55, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / Math.max(1, size.width * size.height))));
        setDpr(d.v);
      }
      d.acc += rawDt;
      d.n++;
      if (d.acc >= 1) {
        const ft = d.acc / d.n;
        const cap = Math.min(window.devicePixelRatio || 1, lo ? 1 : 2);
        let nv = d.v;
        if (ft > 0.04) nv = Math.max(0.5, d.v * 0.85);
        else if (ft < 0.022 && d.v < cap) nv = Math.min(cap, d.v * 1.08);
        // pixel ratio is already at its floor and frames are still slow → one step lighter detail (no ink outlines, fewer motes / shafts, shorter view);
        // fast again at the full pixel ratio → one step back
        if ((window as unknown as { __noadapt?: boolean }).__noadapt) {
          /* look-test frames: keep the full look */
        } else if (ft > 0.045 && d.v <= 0.56 && detail.current < 2) {
          detail.current++;
          st.world.cfg.view = (lo ? 110 : skin.sphere!.view) * (detail.current >= 2 ? 0.8 : 1);
          st.world.invalidate();
        } else if (ft < 0.02 && d.v >= cap - 0.01 && detail.current > 0) {
          detail.current--;
          st.world.cfg.view = (lo ? 110 : skin.sphere!.view) * (detail.current >= 2 ? 0.8 : 1);
          st.world.invalidate();
        }
        if (Math.abs(nv - d.v) > 0.01) (d.v = nv), setDpr(nv);
        d.acc = 0;
        d.n = 0;
      }
    }
    stepSphere(st, inp.current, dt, skin.motion);
    const W = st.world;
    // the planet turns under the player: the player is always at the local origin facing −z; everything else is read in that frame
    const ox = 0;
    const oz = 0;
    const t = st.t;
    const px = 0;
    const pz = 0;
    const R2 = W.R;
    const tl = tmp.tl;
    // the chart: where the world-fixed ground/dust is, relative to the player (accumulated from the per-frame frame change)
    {
      const ch = chart.current;
      const c0 = Math.cos(ch.th), s0 = Math.sin(ch.th);
      ch.tx += st.mv.tx * c0 + st.mv.tz * s0;
      ch.tz += -st.mv.tx * s0 + st.mv.tz * c0;
      ch.th += st.mv.th;
    }
    const moving = st.speed / skin.motion.speed;
    // test hook: hold Bluena's absorb at a given point (?debug=1 pages only)
    const hb = (window as unknown as { __trip?: { holdBl?: number } }).__trip?.holdBl;
    if (hb != null && st.bl.target != null) (st.bl.phase = 'absorb'), (st.bl.t = hb * BL_ABSORB), W.taken.add(st.bl.target);

    // sky colour: toward a warm dusk as the finale nears
    const kF = smooth(0, 14, t - (skin.motion.duration - skin.motion.finale));
    // above My Tree's crown the forest's painted backdrop gives way to an open sky (the cloud layer is what you break through)
    const skyK = skyCfg ? smooth(skyCfg.cloud[0] - 6, skyCfg.cloud[1] + 14, st.y) : 0;
    if (panoMat.current) {
      panoMat.current.color.setRGB(1, 1 - kF * 0.12, 1 - kF * 0.28);
      panoMat.current.opacity = 1 - skyK;
    }
    if (pano.current) pano.current.visible = skyK < 0.99 && !skin.homeLook;
    if (scene.fog && scene.background) {
      // up in the open sky the haze is thin: the islands far across must still show
      // above the canopy the haze thins too (the forest seen from above is the view): wider with height
      const hiK = smooth(45, 130, st.y);
      (scene.fog as THREE.Fog).near = FAR * 0.9 * (1 + hiK * 0.7 + skyK * 0.5);
      (scene.fog as THREE.Fog).far = FAR * 1.6 * (1 + hiK * 0.9 + skyK * 0.9);
      (scene.fog as THREE.Fog).color.copy(colA).lerp(colB, kF * 0.85).lerp(SKY_FOG, skyK);
      (scene.background as THREE.Color).copy(colS).lerp(colB, kF * 0.85).lerp(SKY_BG, skyK);
      cSkyLow.copy((scene.fog as THREE.Fog).color);
      if (skin.homeLook) {
        // the home painting's sky: warm haze at the horizon, lavender, then deep violet-blue with small stars
        cSkyMid.copy(cSkyLow).lerp(HOME_MID, 0.95).lerp(SKY_BG, 0.5 * skyK);
        cSkyTop.copy(HOME_TOP).lerp(colB, kF * 0.35).lerp(SKY_TOP, skyK);
        dome.set(cSkyLow, cSkyMid, cSkyTop, 1 - skyK);
      } else {
        cSkyMid.copy(cSkyLow).lerp(SKY_BG, 0.5 * skyK + 0.15);
        cSkyTop.copy(FOREST_TOP).lerp(colB, kF * 0.6).lerp(SKY_TOP, skyK);
        dome.set(cSkyLow, cSkyMid, cSkyTop);
      }
      dome.mesh.position.copy(camera.position);
    }

    // you: your own mini seen from behind; heading, bank into turns, pitch with climbing, wings flap (faster when flying)
    const bobAmp = calm ? 0.06 : 0.12;
    if (me.current) {
      const bob = Math.sin(t * 2.1) * bobAmp + Math.sin(t * 5.3) * 0.02;
      me.current.position.set(px, st.y + bob, pz);
      tmp.e.set(-st.vy * 0.05 - moving * 0.1, 0, (gentle ? Math.max(-0.08, Math.min(0.08, -st.yawRate * 0.08)) : Math.max(-0.5, Math.min(0.5, -st.yawRate * 0.42))) - (inp.current.hold ? inp.current.dx * 0.1 : 0), 'YXZ');
      me.current.setRotationFromEuler(tmp.e);
    }
    player.update({ t, dt, speed: st.speed, speedMax: skin.motion.speed, yawRate: st.yawRate, vy: st.vy });

    // the camera: behind the heading, swinging round with a lag
    // a small planet's horizon dips below you the higher you fly: tilt the view toward it (more as you climb), so the ground fills the lower frame
    if (skin.sphere?.garden) follow.setLookUp(GARDEN_CAM.look);
    else follow.setLookUp(Math.max(-1.1, (landscape ? 1.5 : 1.1) - 10 * Math.tan(0.3 * Math.acos(R2 / (R2 + Math.min(st.y, 110))))) + (skin.homeLook ? 1.2 * (1 - smooth(8, 45, st.y)) : 0) - (terrainCfg ? 6.5 * smooth(12, 75, st.y) * (1 - smooth(135, 185, st.y)) : 0));
    follow.shift(camera, st.mv.tx, st.mv.tz, st.mv.th);
    // scheme c: the camera swings round faster while you pivot (so the world you turn toward arrives under your finger)
    follow.setYawRate(gentle ? 2.0 : (calm ? 2.2 : 3.2) + (skin.motion.ctl === 'c' ? Math.min(4.5, Math.abs(st.yawRate) * 1.6) : 0));
    follow.update(camera, tmp.v.set(px, st.y, pz), 0, dt);
    // one-handed play: the figure sits low on the screen (about 66% down in portrait, 58% in landscape), the thumb zone stays free
    if (skin.sphere?.simple && (camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      // ?pos=70|75|80|85 (portrait; landscape uses pos-10): where the figure sits, % down the screen. Unshifted it sits at about 59% (portrait) / 57% (landscape).
      const pq = Number(new URLSearchParams(window.location.search).get('pos'));
      const want = (Number.isFinite(pq) && pq >= 55 && pq <= 92 ? pq : skin.sphere?.garden ? 64 : 78) / 100;
      camera.projectionMatrix.elements[9] = Math.max(0, 2 * ((landscape ? want - 0.1 : want) - (landscape ? 0.57 : 0.59)));
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    {
      const pa = tmp.v.set(0, st.y + 0.7, 0).project(camera);
      PAINT.anchor.value.set(pa.x * 0.5 + 0.5, pa.y * 0.5 + 0.5);
    }
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;

    // the far painting is wrapped around you; the tree-line rings and the cloud-sea floor ride with the camera (parallax from turning and from decor)
    // the painted sky rides with the camera; below the level horizon a haze (the planet's air) takes over down to the ground's limb — the planet is a small ball under you, so there is sky below the horizon line
    if (pano.current) pano.current.position.set(cx, cy * 0.5 + 24, cz);
    if (haze.current) {
      haze.current.position.set(cx, cy - 110, cz);
      (haze.current.material as THREE.MeshBasicMaterial).color.copy(colA).lerp(colB, kF * 0.85);
    }
    // the tiny planet: its top is under you; the ground follows in whole mirror-periods so its painting never swims
    BEND.center.value.set(px, 0, pz);
    if (groundRef.current) {
      // the ground is a world-fixed painting: turn the mesh to the chart's axes and slide its texture by where the player is on the chart
      const ch = chart.current;
      groundRef.current.position.set(0, -0.05, 0);
      groundRef.current.rotation.set(-Math.PI / 2, -ch.th, 0, 'YXZ');
      const n = ((FAR + 60) * 2) / GROUND_TILE;
      ground.offset.set(ch.tx / GROUND_TILE, -ch.tz / GROUND_TILE);
      void n;
    }

    PAINT.time.value = t;
    TERR.P.value.set(st.frame.P[0], st.frame.P[1], st.frame.P[2]);
    TERR.T.value.set(st.frame.T[0], st.frame.T[1], st.frame.T[2]);
    TERR.B.value.set(st.frame.B[0], st.frame.B[1], st.frame.B[2]);
    PAINT.bark.value = skin.homeLook ? 1 : 0;
    {
      const bt = skin.homeLook ? tex[BARK_SRC] : undefined;
      if (bt && PAINT.barkTex.value !== bt) (bt.wrapS = bt.wrapT = THREE.RepeatWrapping), (bt.needsUpdate = true), (PAINT.barkTex.value = bt);
      PAINT.hasBark.value = bt ? 1 : 0;
    }
    PAINT.detail = detail.current;
    PAINT.cut.value = useA ? (foliage.includes('c') ? 0.59 : skin.homeLook ? 0.56 : 0.47) : 0;
    let sCore = 0;
    let sNear = 0;
    let sFar = 0;
    if (strokeMat && scene.fog) {
      strokeMat.uniforms.uFogC.value.copy((scene.fog as THREE.Fog).color);
      strokeMat.uniforms.uFogNF.value.set((scene.fog as THREE.Fog).near, (scene.fog as THREE.Fog).far);
    }
    // decor: group the alive cells' cards by kind, then write the pooled instances (nothing is created or destroyed)
    bucket.forEach((b) => (b.length = 0));
    mbucket.forEach((b) => (b.length = 0));
    // a fixed card (the door) faces the start, whatever angle you look from
    let fixedYaw = 0;
    if (skin.sphere!.simple) {
      const hm = W.home();
      const a0 = toLocal(st.frame, hm.dir, R2, tmp.tl);
      const a1 = toLocal(st.frame, offsetDir(hm.dir, 0.3, skin.sphere!.startDist, R2), R2, tmp.tl2);
      fixedYaw = Math.atan2(a1.x - a0.x, a1.z - a0.z);
    }
    const lim = FAR + 6;
    const gardenR = skin.sphere!.garden ?? 0;
    const homeDir0 = gardenR ? W.home().dir : null;
    const islandDirs = homeDir0 ? ISLANDS.map((isl) => offsetDir(homeDir0, isl.az, isl.dist, R2)) : [];
    const consider = (d: Decor) => {
      if (homeDir0 && !d.home && arcDist(d.dir, homeDir0, R2) > gardenR + 1 && !islandDirs.some((x, i) => arcDist(d.dir, x, R2) <= ISLANDS[i].r + 1)) return; // nothing outside the plates
      const L = toLocal(st.frame, d.dir, R2, tl);
      const dist = Math.hypot(L.x - cx, L.z - cz);
      if (d.model != null) {
        const imp = art.impostors?.[d.model];
        if (imp && !d.landmark && dist > IMPOSTOR_DIST) {
          if (dist < lim + 14) bucket[imp[Math.floor(d.phase) % imp.length]]?.push({ d, dist, lx: L.x, lz: L.z });
        } else if (dist < (d.landmark ? FAR * 1.12 : lim + 14)) mbucket[d.model]?.push({ d, dist, lx: L.x, lz: L.z });
      } else if (dist < (d.far ? FAR * 2.7 : d.sky ? FAR * 1.7 : lim)) bucket[d.card]?.push({ d, dist, lx: L.x, lz: L.z });
    };
    for (const c of W.active(st.frame)) for (const d of c.decor) consider(d);
    for (const d of W.extraDecor) consider(d);
    cards.forEach((cd, k) => {
      const im = decorRefs.current[k];
      if (!im) return;
      const list = bucket[k];
      let n = 0;
      const cap = caps.cards[k] ?? 40;
      for (const { d, dist, lx, lz } of list) {
        if (n >= cap) break;
        if (g3dHome && d.card === HOME_CARD.door && dist < 110) continue; // the mesh tree has its own door
        // far ones grow in from the haze; ones right beside the camera shrink away instead of blocking the view
        // (soft clouds keep well away from the lens: up close they would only be a milky wash)
        const dist3 = Math.hypot(dist, d.y - cy);
        const fade = smooth(0, 1, ((d.far ? FAR * 2.7 : d.sky ? FAR * 1.7 : FAR) + 4 - dist) / 24) * (d.landmark && !cd.nearFade ? 1 : cd.opacity ? smooth(35, 90, dist3) : cd.nearFade ? smooth(cd.nearFade * 0.35, cd.nearFade, dist) : smooth(3, 11, dist));
        if (fade <= 0.01) continue;
        const sc = d.scale * fade;
        const hh = cd.h * sc;
        const bob = cd.anchor === 'center' ? Math.sin(t * 0.4 + d.phase) * 0.25 : 0;
        const yc = d.y + bob + (cd.anchor === 'bottom' ? hh / 2 : 0);
        tmp.p.set(lx, yc, lz);
        tmp.q.setFromAxisAngle(Y_AXIS, d.fixed ? fixedYaw : Math.atan2(cx - tmp.p.x, cz - tmp.p.z));
        tmp.s.set(cd.h * cd.aspect * sc * (d.flip ? -1 : 1), hh, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        im.setMatrixAt(n++, tmp.m);
      }
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
    });

    // giant trees (3D models): instanced, each with its own turn and a gentle colour variation
    mbucket.forEach((list, mi) => {
      const im = modelRefs.current[mi];
      if (!im) return;
      let n = 0;
      let hn = 0;
      const hull = hullRefs.current[mi];
      const cap = caps.models[mi] ?? 40;
      for (const { d, dist, lx, lz } of list) {
        if (n >= cap) break;
        // far trees rise out of the planet's horizon instead of popping in (landmarks are handled by the far silhouette)
        if (d.home && wcHome) continue; // watercolour tree variants draw My Tree in CategoryTrees
        if (d.home && homeCard && homeCardRef.current) {
          // My Tree: the painted card pair (height 64), fixed to the planet; the 3D model is not drawn
          const yawH = d.phase + localYaw(st.frame, d.dir, R2);
          for (let c = 0; c < 2; c++) {
            tmp.p.set(lx, 0, lz);
            tmp.q.setFromAxisAngle(Y_AXIS, yawH + c * Math.PI * 0.5);
            const hs0 = d.scale * (homeSplat ? 1.7 : 1.42); // the card is a little taller than the model scale (45 -> 64)
            tmp.s.set(hs0, hs0, hs0);
            tmp.m.compose(tmp.p, tmp.q, tmp.s);
            homeCardRef.current.setMatrixAt(c, tmp.m);
          }
          if (treeLook() === 'g3d') { const hh = homeCard.geo.attributes.aHide as THREE.InstancedBufferAttribute; const nn = g3dNear(dist, true); hh.setX(0, nn); hh.setX(1, nn); hh.needsUpdate = true; }
          homeCardRef.current.count = 2;
          homeCardRef.current.instanceMatrix.needsUpdate = true;
          continue;
        }
        const grow = d.landmark ? 1 : 0.05 + 0.95 * smooth(0, 1, (FAR + 12 - dist) / 40);
        const yawFix = localYaw(st.frame, d.dir, R2);
        tmp.p.set(lx, d.y, lz);
        tmp.q.setFromAxisAngle(Y_AXIS, d.phase + yawFix);
        tmp.s.set(d.scale, d.scale * grow, d.scale);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        im.setMatrixAt(n, tmp.m);
        // per-instance tint: a leaf-green family (some trees warmer, some cooler) so a forest is not one colour
        im.setColorAt(n, tmp.c.setRGB(0.5 + 0.2 * d.tint, 0.84 + 0.1 * Math.sin(d.tint * 9), 0.52 + 0.18 * (1 - d.tint)));
        n++;
        if (useA && d.crown && strokeNear.current && strokeFar.current) {
          // brush-stroke crown: one instance of the shared stroke-crown geometry per tree (near = many fine strokes, far = a few big ones)
          const near2 = dist < 130;
          const im2 = near2 ? strokeNear.current : strokeFar.current;
          const k = near2 ? sNear : sFar;
          if (k < (near2 ? (detail.current >= 1 ? 8 : STROKE_NEAR_MAX) : (detail.current >= 1 ? 30 : STROKE_FAR_MAX))) {
            // My Tree's crown reaches lower, down over the cut (a dark ceiling under the strokes instead of the model's bare branch plate)
            const cy0 = d.home && skin.homeLook ? d.scale * 0.58 : d.home ? d.scale * 0.42 : d.crown.y0;
            const ry = ((d.crown.y1 - cy0) / 2) * grow;
            const rx = d.home && skin.homeLook ? d.scale * 0.27 : d.crown.r * 1.12;
            tmp.p.set(lx, d.y + ((cy0 + d.crown.y1) / 2) * grow, lz);
            tmp.q.setFromAxisAngle(Y_AXIS, d.phase + yawFix);
            tmp.s.set(rx, Math.max(0.01, ry), rx);
            tmp.m.compose(tmp.p, tmp.q, tmp.s);
            im2.setMatrixAt(k, tmp.m);
            im2.setColorAt(k, tmp.c.setRGB(0.5 + 0.16 * d.tint, 0.5 + 0.12 * Math.sin(d.tint * 9), 0.46 + 0.14 * (1 - d.tint)));
            if (near2) sNear++; else sFar++;
            // the dark core of the crown (the shade between the strokes): a slightly smaller ellipsoid
            if (coreRef.current && sCore < STROKE_NEAR_MAX + STROKE_FAR_MAX) {
              tmp.s.set(rx * 0.8, Math.max(0.01, ry * 0.78), rx * 0.8);
              tmp.m.compose(tmp.p, tmp.q, tmp.s);
              coreRef.current.setMatrixAt(sCore++, tmp.m);
            }
          }
        }
        if (hull && !useA && hn < HULL_MAX && detail.current < 1 && dist < HULL_DIST && dist > (d.crown?.r ?? 0) + 10) hull.setMatrixAt(hn++, tmp.m);
      }
      if (hull) {
        hull.count = hn;
        hull.instanceMatrix.needsUpdate = true;
      }
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });

    if (coreRef.current) {
      coreRef.current.count = sCore;
      coreRef.current.instanceMatrix.needsUpdate = true;
    }
    for (const [im, n] of [[strokeNear.current, sNear], [strokeFar.current, sFar]] as const) {
      if (!im) continue;
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    fineRefs.current.forEach((fm, i) => {
      if (!fm || !strokeNear.current) return;
      fm.count = detail.current >= 2 && i > 0 ? 0 : sNear;
      if (!fm.count) return;
      (fm.instanceMatrix.array as Float32Array).set((strokeNear.current.instanceMatrix.array as Float32Array).subarray(0, sNear * 16));
      fm.instanceMatrix.needsUpdate = true;
      if (strokeNear.current.instanceColor && fm.instanceColor) { (fm.instanceColor.array as Float32Array).set((strokeNear.current.instanceColor.array as Float32Array).subarray(0, sNear * 3)); fm.instanceColor.needsUpdate = true; }
    });
    (window as unknown as { __tripdbg?: unknown }).__tripdbg = { scene, plaza: plazaRef.current ? [plazaRef.current.position.toArray(), plazaRef.current.rotation.y, plazaRef.current.visible] : null, sn: [sNear, sFar, strokeNear.current?.count, strokeFar.current?.count], models: modelRefs.current.map((m) => m?.count ?? -1), mb: mbucket.map((b) => b.length), loaded: models.map((m) => !!m), cards: decorRefs.current.map((m) => m?.count ?? -1), ground: groundRef.current ? { mw: groundRef.current.matrixWorld.toArray().map((v) => +v.toFixed(2)), cam: camera.position.toArray(), bs: groundRef.current.geometry.boundingSphere, p: groundRef.current.position.toArray(), r: groundRef.current.rotation.toArray(), off: [ground.offset.x, ground.offset.y], rep: [ground.repeat.x, ground.repeat.y], vis: groundRef.current.visible } : null, chart: chart.current };

    if (skin.homeLook) {
      const home0 = W.home();
      const A = toLocal(st.frame, home0.dir, R2, tmp.tl);
      const ax = A.x, az2 = A.z;
      const B2 = toLocal(st.frame, offsetDir(home0.dir, 0, 10, R2), R2, tmp.tl2);
      if (gardenSea.current) {
        gardenSea.current.position.set(cx, -9, cz);
        const tx = cloudTexs[0];
        tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
        tx.repeat.set(2.2, 2.2);
        tx.offset.set(chart.current.tx / 240, -chart.current.tz / 240);
      }
      if (plazaRef.current) {
        plazaRef.current.position.set(ax, 0.12, az2);
        plazaRef.current.rotation.y = -Math.atan2(B2.z - az2, B2.x - ax);
        plazaRef.current.visible = Math.hypot(ax, az2) < FAR + PLAZA_R;
      }
      if (ISLANDS.length) {
        // each island plate and the stepping stones along its path (planet-fixed spots, placed in the local frame each frame)
        const home1 = home0.dir;
        const yawP = -Math.atan2(B2.z - az2, B2.x - ax);
        ISLANDS.forEach((isl, i) => {
          const g = islandRefs.current[i];
          if (!g) return;
          const Li = toLocal(st.frame, offsetDir(home1, isl.az, isl.dist, R2), R2, tmp.tl);
          g.position.set(Li.x, 0.12, Li.z);
          g.rotation.y = yawP;
          g.visible = Math.hypot(Li.x, Li.z) < FAR + isl.r + 30;
        });
        if (stonesRef.current) {
          const sr = stonesRef.current;
          let n = 0;
          ISLANDS.forEach((isl) => {
            for (let k = 0; k < 6; k++) {
              const d0 = GARDEN + 2.5 + ((isl.dist - isl.r - GARDEN - 5) * (k + 0.5)) / 6;
              const Ls = toLocal(st.frame, offsetDir(home1, isl.az + Math.sin(k * 1.9) * 0.03, d0, R2), R2, tmp.tl);
              tmp.q.setFromAxisAngle(AXIS_X, -Math.PI / 2);
              tmp.p.set(Ls.x, 0.35, Ls.z);
              tmp.s.set(1 - k * 0.04, 1 - k * 0.04, 1);
              tmp.m.compose(tmp.p, tmp.q, tmp.s);
              sr.setMatrixAt(n++, tmp.m);
            }
          });
          sr.count = n;
          sr.instanceMatrix.needsUpdate = true;
        }
      }
      if (panelRef.current) {
        // the far view painted ahead of the start, fixed to the planet's heading (it turns with the world)
        const ch = chart.current;
        panelRef.current.position.set(cx, cy * 0.7 + 22, cz);
        panelRef.current.rotation.y = -ch.th;
        panelRef.current.children.forEach((c) => (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - skyK));
        panelRef.current.visible = skyK < 0.98;
      }
      // the four compass landmarks of the sky (world-fixed, riding with the camera and turning with the world)
      {
        const ch = chart.current;
        (art.skyCards ?? []).forEach((sc, i) => {
          const m = skyRefs.current[i];
          if (!m) return;
          const th = Math.PI - sc.az - ch.th;
          m.position.set(cx + 150 * Math.sin(th), cy * 0.7 + sc.elev, cz + 150 * Math.cos(th));
          m.rotation.y = th + Math.PI;
          // they stay in the sky world too (the compass landmarks of the sky never go away): lifted a little when you are high so they sit on the horizon of the cloud sea
          m.position.y += skyK * 60;
        });
      }
    }

    // My Tree's works: framed pictures bobbing round the home trunk (billboards), visible when you are near enough to read them
    {
      const home = W.home();
      const HL = toLocal(st.frame, home.dir, R2, tmp.tl2);
      for (let i = 0; i < MYW; i++) {
        const g = myG.current[i];
        if (!g) continue;
        const a = (i / MYW) * Math.PI * 2 + 0.4 + t * 0.03;
        const rad = 30 + (i % 3) * 8;
        const px2 = HL.x + Math.cos(a) * rad;
        const pz2 = HL.z + Math.sin(a) * rad;
        const dist2 = Math.hypot(px2 - cx, pz2 - cz);
        g.visible = dist2 < FAR && dist2 > 8;
        if (!g.visible) continue;
        g.position.set(px2, 20 + (i % 4) * 12 + Math.sin(t * 0.6 + i) * 0.8, pz2);
        g.rotation.y = Math.atan2(cx - px2, cz - pz2);
        const sc = 3.6 + Math.min(2.5, Math.max(0, dist2 - 40) / 50);
        g.scale.setScalar(sc);
        const am = myArt.current[i];
        const url = works[i % works.length];
        const mat = am?.material as THREE.MeshBasicMaterial | undefined;
        if (mat && tex[url] && mat.map !== tex[url]) (mat.map = tex[url]!), (mat.needsUpdate = true);
      }
    }

    // the cloud-sea layers (world-fixed paintings that follow you): only worth drawing when you are up near/above them
    if (skyCfg) {
      const ch = chart.current;
      for (let k = 0; k < 2; k++) {
        const m = seaRefs.current[k];
        if (!m) continue;
        m.visible = st.y > skyCfg.cloud[0] - 70;
        const T = 120 - k * 25;
        m.position.set(0, k ? skyCfg.cloud[1] - 8 : skyCfg.cloud[0] + 10, 0);
        m.rotation.set(-Math.PI / 2, -ch.th, 0, 'YXZ');
        const u = (ch.tx + t * (k ? -0.6 : 0.4)) / T;
        const v = -(ch.tz) / T;
        m.scale.set(1, 1, 1);
        cloudTexs[k].offset.set(u, v);
        cloudTexs[k].repeat.set(460 / T, 460 / T);
      }
    }
    // name tags over My Tree, friends' trees, the secret grove and the sky islands
    {
      let nt = 0;
      const put = (text: string, lx: number, ly: number, lz: number, maxD: number) => {
        const m = tagMesh.current[nt];
        if (!m || nt >= NTAG) return;
        const d3 = Math.hypot(lx - cx, ly - cy, lz - cz);
        if (d3 > maxD || d3 < 10) return;
        if (tagTxt.current[nt] !== text) {
          tagTxt.current[nt] = text;
          drawTag(tagTex[nt].image as HTMLCanvasElement, text);
          tagTex[nt].needsUpdate = true;
        }
        m.visible = true;
        m.position.set(lx, ly, lz);
        m.rotation.y = Math.atan2(cx - lx, cz - lz);
        m.scale.setScalar(1 + d3 * 0.03);
        nt++;
      };
      for (const lm of W.landmarks()) {
        const L = toLocal(st.frame, lm.dir, R2, tmp.tl);
        put(lm.home ? (W.cfg.homeName ?? 'マイツリー') : NAMES[lm.name % NAMES.length] + 'の木', L.x, lm.h + 9, L.z, FAR + 90);
      }
      if (W.secretDir) {
        const L = toLocal(st.frame, W.secretDir, R2, tmp.tl);
        put('ひみつの森', L.x, 118, L.z, 110);
      }
      if (skyCfg && st.y > skyCfg.cloud[0]) for (const isl of W.islands) {
        const L = toLocal(st.frame, isl.dir, R2, tmp.tl);
        put(isl.name, L.x, isl.y + isl.scale * 3.6, L.z, 260);
      }
      for (let i = nt; i < NTAG; i++) { const m = tagMesh.current[i]; if (m) m.visible = false; }
    }

    // the world-trees seen from afar (My Tree and friends' trees): a hazy silhouette of each landmark beyond the fog; the planet's own horizon hides them when too far
    const treeCardTex = skin.homeLook ? tex[TREE_HOME_SRC] : undefined;
    if (farCard.current) {
      let n = 0;
      const im0 = treeCardTex?.image as { width: number; height: number } | undefined;
      const asp = im0 ? im0.width / im0.height : 0.667;
      if (treeCardTex) for (const lm of W.landmarks()) {
        const L = toLocal(st.frame, lm.dir, R2, tl);
        if (L.arc < FAR * 1.12 || n >= 8) continue;
        tmp.p.set(L.x, 0, L.z);
        tmp.q.setFromAxisAngle(Y_AXIS, Math.atan2(cx - L.x, cz - L.z));
        tmp.s.set(lm.h * asp * 1.05, lm.h * 1.02, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        farCard.current.setMatrixAt(n++, tmp.m);
      }
      farCard.current.count = n;
      farCard.current.instanceMatrix.needsUpdate = true;
    }
    if (farTree.current && !treeCardTex) {
      let n = 0;
      for (const lm of W.landmarks()) {
        const L = toLocal(st.frame, lm.dir, R2, tl);
        if (L.arc < FAR * 1.12 || n >= 8) continue;
        tmp.p.set(L.x, 0, L.z);
        tmp.q.identity();
        tmp.s.set(lm.h, lm.h, lm.h);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        farTree.current.setMatrixAt(n++, tmp.m);
      }
      farTree.current.count = n;
      farTree.current.instanceMatrix.needsUpdate = true;
    }

    // painted light shafts: tall soft brush layers slanting through the canopy (normal blending, no glow), drifting slowly
    if (shafts.current) {
      const n = detail.current >= 1 ? 5 : lo ? 7 : 14;
      shafts.current.count = n;
      const B = 190;
      for (let i = 0; i < n; i++) {
        const bx = (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * B;
        const bz = (Math.abs(Math.sin(i * 78.233) * 12345.678) % 1) * B;
        const ch = chart.current;
        const ux = ((((bx - ch.tx) % B) + B) % B) - B / 2;
        const uz = ((((bz - ch.tz) % B) + B) % B) - B / 2;
        const wx = ux * Math.cos(ch.th) - uz * Math.sin(ch.th);
        const wz = ux * Math.sin(ch.th) + uz * Math.cos(ch.th);
        const sway = Math.sin(t * 0.15 + i) * 3;
        tmp.p.set(wx + sway, 38, wz);
        const yaw = Math.atan2(cx - tmp.p.x, cz - tmp.p.z);
        tmp.q.setFromEuler(tmp.e.set(0, yaw, Math.PI / 2 + 0.32 + Math.sin(i) * 0.08, 'YXZ'));
        // none close to the camera (a shaft right at the lens would just be a milky wash)
        const near = smooth(30, 70, Math.hypot(wx - cx, wz - cz));
        tmp.s.set(105 * near + 0.001, (9 + (i % 4) * 3) * near + 0.001, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        shafts.current.setMatrixAt(i, tmp.m);
      }
      shafts.current.instanceMatrix.needsUpdate = true;
    }

    // creatures: the nearest ones get a pooled slot (a mini seen from the angle it is flying at, or a winged painting)
    W.creaturesNear(st.frame, FAR + 4, near);
    const arcOf = (c: Creature) => Math.acos(Math.max(-1, Math.min(1, c.dir[0] * st.frame.P[0] + c.dir[1] * st.frame.P[1] + c.dir[2] * st.frame.P[2])));
    near.sort((a, b) => arcOf(a) - arcOf(b));
    const top = near.length > NS ? near.slice(0, NS) : near;
    for (let i = 0; i < NS; i++) if (slots[i].id != null && !top.some((c) => c.id === slots[i].id)) slots[i].id = null;
    for (const c of top) {
      if (slots.some((s, i) => i < NS && s.id === c.id)) continue;
      const free = slots.findIndex((s, i) => i < NS && s.id == null);
      if (free >= 0) slots[free].id = c.id;
    }
    const absorbing = st.bl.phase === 'absorb' ? st.bl.target : null;
    for (let i = 0; i < NS; i++) {
      const g = slotG.current[i];
      if (!g) continue;
      const sl = slots[i];
      const c = sl.id != null ? W.creature(sl.id) : null;
      if (!c || (W.taken.has(c.id) && c.id !== absorbing)) {
        g.visible = false;
        continue;
      }
      // a lazy loop around its spot, heading along the loop (the same loop the dash aims at)
      const cp = sphereCreatureAt(c, t, st.frame, R2, cpos);
      const vx = cp.vx;
      const vz = cp.vz;
      const bx = cp.x - ox;
      const bz = cp.z - oz;
      const by = cp.y;
      const dx = bx - cx;
      const dz = bz - cz;
      const dist = Math.hypot(dx, dz);
      const fade = smooth(0, 1, (FAR + 2 - dist) / 22);
      sl.pos.set(bx, by, bz);
      g.position.set(bx, by, bz);
      g.rotation.y = Math.atan2(cx - bx, cz - bz);
      const story = slotStory.current[i];
      // far ones are drawn a little larger so they stay visible and tappable; ones right at the camera shrink away instead of covering the view
      const grow = (1 + Math.min(2.4, Math.max(0, dist - 10) / 38)) * fade * smooth(1.5, 6.5, dist);
      const fl = 0.5 + 0.5 * Math.sin(t * (7 + (c.phase % 3)) + c.phase);
      const av = creatureAv[i];
      if (c.kind === 'mini' && mn) {
        av.object.visible = true;
        av.apply({ who: c.who, dx, dz, vx, vz, dist, grow, flutter: fl, tag: dist < 12 && !W.taken.has(c.id) ? NAMES[c.who - 1] : null });
        if (story) story.visible = false;
      } else {
        // a story character: a painting with butterfly wings
        av.object.visible = false;
        if (story) {
          story.visible = true;
          story.scale.setScalar(grow);
          const artM = slotArt.current[i];
          if (artM) {
            const url = works[c.work % works.length];
            const mat = artM.material as THREE.MeshBasicMaterial;
            if (tex[url] && mat.map !== tex[url]) (mat.map = tex[url]!), (mat.needsUpdate = true);
          }
          const wl = slotWL.current[i];
          const wr = slotWR.current[i];
          const sw = 0.35 + 0.65 * fl;
          if (wl) wl.scale.x = sw * (wingTex ? wingTex.wl[2] / wingTex.wl[3] : 0.55) * 2.6;
          if (wr) wr.scale.x = sw * (wingTex ? wingTex.wr[2] / wingTex.wr[3] : 0.55) * 2.6;
        }
      }
      g.visible = fade > 0.02;
    }

    // Bluena: follows at your shoulder with a lag; on a tap it flies out, opens, draws the work in, comes back
    const hx = 1;
    const hz = 0;
    const fx = 0;
    const fz = -1;
    const rest = tmp.p.set(px + hx * 1.15 - fx * 0.1, st.y + 0.95 + Math.sin(t * 1.7) * 0.1, pz + hz * 1.15 - fz * 0.1);
    const b = st.bl;
    const tgt = b.target != null ? W.creature(b.target) : null;
    const tslot = b.target != null ? slots.find((s) => s.id === b.target) : undefined;
    const tgtFlat = tgt ? (tslot ? tslot.pos : (() => { const c2 = sphereCreatureAt(tgt, t, st.frame, R2, cpos); return tmp.v.set(c2.x, c2.y, c2.z); })()) : null;
    const tgtBent = tgtFlat ? bendPoint(px, pz, tgtFlat.x, tgtFlat.y, tgtFlat.z, R) : null;
    const tgtPos = tgtBent ? tmp.v2.set(tgtBent[0], tgtBent[1], tgtBent[2]) : null;
    if (b.phase === 'idle' || !tgtPos) blPos.lerp(rest, 1 - Math.exp(-7 * dt));
    else if (b.phase === 'out') blPos.lerp(tgtPos, Math.min(1, b.t / BL_OUT) ** 2 * 0.6 + 0.08);
    else if (b.phase === 'absorb') blPos.lerp(tgtPos, 0.2);
    else blPos.lerp(rest, Math.min(1, 0.12 + (b.t / BL_BACK) * 0.5));
    const blLook = Math.atan2(cx - blPos.x, cz - blPos.z);
    if (bl.current) {
      bl.current.position.copy(blPos);
      bl.current.rotation.set(0, blLook, Math.sin(t * 1.3) * 0.08);
      const pulse = b.phase === 'absorb' ? 1.15 + Math.sin((b.t / BL_ABSORB) * Math.PI) * 0.25 : 1;
      bl.current.scale.setScalar(pulse);
    }
    const isOpen = b.phase === 'out' || b.phase === 'absorb';
    if (blOpen.current) blOpen.current.visible = isOpen;
    if (blClosed.current) blClosed.current.visible = !isOpen;

    // the work card shrinking into Bluena while absorbing (the creature itself is already gone), and Bluena's ink swirl
    const kk = b.phase === 'absorb' && tgtPos ? Math.min(1, (b.t / BL_ABSORB) * 1.15) : -1;
    const cardPos = tmp.p;
    if (absorbG.current) {
      absorbG.current.visible = kk >= 0;
      if (kk >= 0 && tgtPos && tgt) {
        cardPos.copy(tgtPos).lerp(blPos, kk);
        absorbG.current.position.copy(cardPos);
        absorbG.current.scale.setScalar(Math.max(0.02, 1.2 * (1 - kk * 0.98)));
        absorbG.current.rotation.set(0, blLook, kk * 5);
        const wm = absorbArt.current?.material as THREE.MeshBasicMaterial | undefined;
        const url = works[tgt.work % works.length];
        if (wm && tex[url] && wm.map !== tex[url]) (wm.map = tex[url]!), (wm.needsUpdate = true);
      }
    }
    if (swirlBrush.current) {
      const n = swirlBrush.current.count;
      for (let i = 0; i < n; i++) {
        let sc = 0.0001;
        let a = 0;
        tmp.p.copy(blPos);
        if (kk >= 0 && tgtPos) {
          const r0 = 0.55 + (i % 4) * 0.28;
          const ang = (i / n) * Math.PI * 2 + kk * 7;
          const rr = r0 * (1 - kk) + 0.1;
          tmp.p.set(tgtPos.x + (blPos.x - tgtPos.x) * kk + Math.cos(ang) * rr * Math.cos(blLook), tgtPos.y + (blPos.y - tgtPos.y) * kk + Math.sin(ang) * rr * 0.85, tgtPos.z + (blPos.z - tgtPos.z) * kk - Math.cos(ang) * rr * Math.sin(blLook) + 0.1);
          a = ang + Math.PI / 2;
          sc = (1 - kk * 0.55) * (kk > 0.88 ? (1 - kk) / 0.12 : 1);
        }
        tmp.q.setFromEuler(tmp.e.set(0, blLook, a, 'YXZ'));
        tmp.s.set(Math.max(0.0001, sc) * 1.5, Math.max(0.0001, sc) * 0.34, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        swirlBrush.current.setMatrixAt(i, tmp.m);
        swirlBrush.current.setColorAt(i, tmp.c.set(SWIRL_INK[i % SWIRL_INK.length]));
      }
      swirlBrush.current.instanceMatrix.needsUpdate = true;
      if (swirlBrush.current.instanceColor) swirlBrush.current.instanceColor.needsUpdate = true;
    }

    // the finale's arrival: a big ring of ink strokes opens around the grove
    if (burst.current) {
      const fn = st.finale;
      const k = fn && fn.arrived >= 0 ? Math.min(1, (t - fn.arrived) / FINALE_BURST) : -1;
      const n = burst.current.count;
      const bL = fn ? toLocal(st.frame, fn.bdir, R2, tmp.tl2) : tmp.tl2;
      for (let i = 0; i < n; i++) {
        let sc = 0.0001;
        tmp.p.set(0, -50, 0);
        let a = 0;
        if (k >= 0 && fn) {
          const ring2 = i % 3;
          const ang = (i / n) * Math.PI * 2 * 3 + k * 2.2 * (ring2 + 1);
          const rr = (3 + k * (14 + ring2 * 5)) * (0.6 + 0.4 * Math.sin(i));
          tmp.p.set(bL.x + Math.cos(ang) * rr, st.y + 1 + ring2 * 2.4 + Math.sin(ang * 2) * 2 + k * 4, bL.z + Math.sin(ang) * rr);
          a = ang + Math.PI / 2;
          sc = 4.2 * Math.sin(Math.min(1, k * 1.1) * Math.PI) ** 0.7;
        }
        tmp.q.setFromEuler(tmp.e.set(0, Math.atan2(cx - tmp.p.x, cz - tmp.p.z), a, 'YXZ'));
        tmp.s.set(Math.max(0.0001, sc), Math.max(0.0001, sc) * 0.3, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        burst.current.setMatrixAt(i, tmp.m);
        burst.current.setColorAt(i, tmp.c.set(SWIRL_INK[i % SWIRL_INK.length]));
      }
      burst.current.instanceMatrix.needsUpdate = true;
      if (burst.current.instanceColor) burst.current.instanceColor.needsUpdate = true;
    }

    // a light ink trail in your robe colour while you fly (behind you along the heading)
    trailAcc.current += dt * (0.2 + moving * 2.4) * 20;
    while (trailAcc.current > 1) {
      trailAcc.current -= 1;
      const p = trailPts[trailHead.current++ % trailPts.length];
      const ch = chart.current;
      const lx = (Math.random() - 0.5) * 0.5;
      const lz = 0.7 + (Math.random() - 0.5) * 0.5;
      // stored on the chart (world-fixed): chart = T + R(Θ)·local
      p.p.set(ch.tx + lx * Math.cos(ch.th) + lz * Math.sin(ch.th), st.y + 0.3 + (Math.random() - 0.5) * 0.3, ch.tz - lx * Math.sin(ch.th) + lz * Math.cos(ch.th));
      p.age = 0;
    }
    if (trail.current) {
      trailPts.forEach((p, i) => {
        p.age += dt;
        const k = p.age / 1.3;
        tmp.s.setScalar(k >= 1 ? 0.0001 : 0.22 * (1 - k) * (1 - k * 0.5));
        const ch = chart.current;
        const ux = p.p.x - ch.tx;
        const uz = p.p.z - ch.tz;
        tmp.p.set(ux * Math.cos(ch.th) - uz * Math.sin(ch.th), p.p.y, ux * Math.sin(ch.th) + uz * Math.cos(ch.th));
        tmp.m.compose(tmp.p, tmp.q.identity(), tmp.s);
        trail.current!.setMatrixAt(i, tmp.m);
      });
      trail.current.instanceMatrix.needsUpdate = true;
    }
    // floating motes in the light: a fixed box that wraps around you, so there is always dust drifting past
    if (motes.current) {
      const n = detail.current >= 1 ? 16 : lo ? 14 : 44;
      motes.current.count = n;
      const B = 36;
      for (let i = 0; i < n; i++) {
        const rx = (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * B;
        const rz = (Math.abs(Math.sin(i * 78.233) * 12345.678) % 1) * B;
        const ch = chart.current;
        const ux = ((((rx - ch.tx) % B) + B) % B) - B / 2;
        const uz = ((((rz - ch.tz) % B) + B) % B) - B / 2;
        const wx = ux * Math.cos(ch.th) - uz * Math.sin(ch.th);
        const wz = ux * Math.sin(ch.th) + uz * Math.cos(ch.th);
        tmp.p.set(wx + Math.sin(t * 0.5 + i) * 0.3, 0.5 + ((i * 3.7) % 14) + Math.sin(t * 0.8 + i) * 0.3, wz);
        tmp.s.setScalar(0.09 + (i % 3) * 0.04);
        tmp.q.setFromAxisAngle(Y_AXIS, Math.atan2(cx - tmp.p.x, cz - tmp.p.z));
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        motes.current.setMatrixAt(i, tmp.m);
      }
      motes.current.instanceMatrix.needsUpdate = true;
    }
    // the sun is planet-fixed: its direction in the local flat frame turns with the planet (lit and shaded sides of the crowns stay put on the trees)
    {
      const psi = localYaw(st.frame, st.frame.P, R2);
      const b = psi + 0.7;
      PAINT.sun.value.set(Math.sin(b) * 0.8, 0.6, Math.cos(b) * 0.8).normalize();
    }
    // brush effects (look d): drifting petal / pollen dabs, ink birds far off, long horizontal mist strokes, the swirling sky (world-fixed)
    if (fx) {
      const ch = chart.current;
      const wrap = (v: number, B: number) => ((((v) % B) + B) % B) - B / 2;
      const to = (ux: number, uz: number) => [ux * Math.cos(ch.th) - uz * Math.sin(ch.th), ux * Math.sin(ch.th) + uz * Math.cos(ch.th)] as const;
      if (petals.current) {
        const n = detail.current >= 1 ? 14 : lo ? 18 : 32;
        petals.current.count = n;
        const B = 44;
        const pal = ['#f2a4bc', '#f3cf6a', '#fff2d8', '#bba6ea', '#f08a5a'];
        for (let i = 0; i < n; i++) {
          const rx = (Math.abs(Math.sin(i * 12.9898 + 1.3) * 43758.5453) % 1) * B;
          const rz = (Math.abs(Math.sin(i * 78.233 + 2.1) * 12345.678) % 1) * B;
          const ux = wrap(rx - ch.tx + Math.sin(t * 0.3 + i) * 1.2, B);
          const uz = wrap(rz - ch.tz + t * 0.4 * (0.5 + (i % 3) * 0.3), B);
          const [wx, wz] = to(ux, uz);
          const wy = 1 + ((i * 5.3) % 20) - ((t * (0.35 + (i % 4) * 0.1)) % 20);
          tmp.p.set(wx, wy < 0.3 ? wy + 20 : wy, wz);
          tmp.q.setFromAxisAngle(AXIS_Z, t * (0.8 + (i % 5) * 0.3) + i).premultiply(tmp.q2.setFromAxisAngle(Y_AXIS, Math.atan2(cx - tmp.p.x, cz - tmp.p.z)));
          tmp.s.setScalar(0.22 + (i % 4) * 0.06);
          tmp.m.compose(tmp.p, tmp.q, tmp.s);
          petals.current.setMatrixAt(i, tmp.m);
          petals.current.setColorAt(i, tmp.c.set(pal[i % pal.length]));
        }
        petals.current.instanceMatrix.needsUpdate = true;
        if (petals.current.instanceColor) petals.current.instanceColor.needsUpdate = true;
      }
      if (birds.current) {
        const n = detail.current >= 1 ? 0 : 6;
        birds.current.count = n;
        const B = 260;
        for (let i = 0; i < n; i++) {
          const rx = (Math.abs(Math.sin(i * 31.7 + 0.5) * 9371.3) % 1) * B;
          const rz = (Math.abs(Math.sin(i * 17.3 + 4.1) * 7211.9) % 1) * B;
          const a = t * (0.16 + (i % 3) * 0.05) + i * 2;
          const ux = wrap(rx - ch.tx + Math.cos(a) * 18, B);
          const uz = wrap(rz - ch.tz + Math.sin(a) * 18, B);
          const [wx, wz] = to(ux, uz);
          tmp.p.set(wx, 20 + (i % 4) * 7 + Math.sin(t * 0.7 + i) * 1.5, wz);
          tmp.q.setFromAxisAngle(Y_AXIS, Math.atan2(cx - tmp.p.x, cz - tmp.p.z));
          const flap = 0.55 + 0.45 * Math.sin(t * (5 + (i % 3)) + i);
          tmp.s.set(2.4, 2.4 * flap, 1);
          tmp.m.compose(tmp.p, tmp.q, tmp.s);
          birds.current.setMatrixAt(i, tmp.m);
        }
        birds.current.instanceMatrix.needsUpdate = true;
      }
      if (mist.current) {
        const n = detail.current >= 1 ? 6 : 10;
        mist.current.count = n;
        const B = 110;
        for (let i = 0; i < n; i++) {
          const rx = (Math.abs(Math.sin(i * 5.7 + 0.9) * 5231.7) % 1) * B;
          const rz = (Math.abs(Math.sin(i * 9.1 + 3.3) * 3317.2) % 1) * B;
          const ux = wrap(rx - ch.tx + t * 0.6, B);
          const uz = wrap(rz - ch.tz, B);
          const [wx, wz] = to(ux, uz);
          tmp.p.set(wx, 1.4 + (i % 3) * 0.7, wz);
          tmp.q.setFromAxisAngle(Y_AXIS, Math.atan2(cx - tmp.p.x, cz - tmp.p.z));
          tmp.s.set(16 + (i % 4) * 4, 2.6, 1);
          tmp.m.compose(tmp.p, tmp.q, tmp.s);
          mist.current.setMatrixAt(i, tmp.m);
        }
        mist.current.instanceMatrix.needsUpdate = true;
      }
      if (swirl.current) {
        swirl.current.position.set(cx, cy, cz);
        swirl.current.rotation.y = -ch.th;
        (fx.sky.uniforms.uTime as { value: number }).value = t;
        swirl.current.visible = skyK < 0.98;
      }
    }
    // speed lines during a tap-dash: a few ink strokes streaming past at the screen's edges (brush strokes, not glow)
    dashK.current += ((st.dash ? 1 : 0) - dashK.current) * (1 - Math.exp(-(st.dash ? 14 : 6) * dt));
    if (lines.current) {
      const n = lines.current.count;
      const k = dashK.current;
      camera.updateMatrixWorld();
      for (let i = 0; i < n; i++) {
        let sc = 0.0001;
        tmp.p.set(0, -50, 0);
        if (k > 0.05) {
          const ang = (i / n) * Math.PI * 2 + Math.sin(i * 3.1) * 0.3;
          const rr = 1.6 + ((i * 7) % 5) * 0.45;
          const zz = -(3 + ((((t * 9 + i * 1.37) % 1) + 1) % 1) * 9);
          tmp.v.set(Math.cos(ang) * rr * 1.1, Math.sin(ang) * rr * 1.5, zz).applyMatrix4(camera.matrixWorld);
          tmp.p.copy(tmp.v);
          sc = k * (0.9 + (i % 3) * 0.3);
        }
        tmp.q.copy(camera.quaternion);
        tmp.e.set(0, 0, Math.atan2(Math.sin((i / n) * Math.PI * 2), Math.cos((i / n) * Math.PI * 2)), 'XYZ');
        tmp.q.multiply(new THREE.Quaternion().setFromEuler(tmp.e));
        tmp.s.set(Math.max(0.0001, sc) * 1.5, Math.max(0.0001, sc) * 0.07, 1);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        lines.current.setMatrixAt(i, tmp.m);
        lines.current.setColorAt(i, tmp.c.set(SWIRL_INK[(i + 3) % 3 === 0 ? 0 : 1]));
      }
      lines.current.instanceMatrix.needsUpdate = true;
      if (lines.current.instanceColor) lines.current.instanceColor.needsUpdate = true;
    }
    // ground-hugging: landmarks are noticed when you reach them (a few times a second is plenty)
    if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) visitSphereLandmarks(st);
  });

  const backTex = art.backdrop ? tex[art.backdrop] : undefined;
  const brushTex = tex[brushSrc];
  const wingsReady = !!wingTex;
  useEffect(() => {
    // wrapped around you: the painting repeats (mirrored, so there is no seam) 4× round the far panorama, 8× round each tree-line ring
    // above and below the painting's own edges it continues as its mirror image (more sky, a canopy going on down), so there is no hard edge
    // the painting wraps once vertically (no mirrored copy above it → no kaleidoscope sky): its top fades into the sky dome, its foot into the haze
    if (backTex) (backTex.wrapS = THREE.MirroredRepeatWrapping), (backTex.wrapT = THREE.ClampToEdgeWrapping), backTex.repeat.set(4, 1), backTex.offset.set(0, 0), (backTex.needsUpdate = true);
    (art.bands ?? []).forEach((u) => { const k = tex[u]; if (k) (k.wrapS = THREE.MirroredRepeatWrapping), k.repeat.set(8, 1), (k.needsUpdate = true); });
  }, [backTex, art.bands, tex]);
  return (
    <>
      <primitive object={dome.mesh} />
      {GARDEN ? (
        <mesh ref={gardenSea} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-6}>
          <planeGeometry args={[520, 520, 24, 24]} />
          <meshBasicMaterial map={cloudTexs[0]} transparent opacity={0.96} depthWrite={false} side={THREE.DoubleSide} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendsea2'} />
        </mesh>
      ) : null}
      {skyCfg ? [0, 1].map((k) => (
        <mesh key={`sea${k}`} ref={(m) => void (seaRefs.current[k] = m)} renderOrder={-3 + k} visible={false}>
          <planeGeometry args={[460, 460, 28, 28]} />
          <meshBasicMaterial map={cloudTexs[k]} transparent opacity={k ? 0.86 : 0.95} depthWrite={false} side={THREE.DoubleSide} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendsea'} />
        </mesh>
      )) : null}
      {Array.from({ length: NTAG }, (_, i) => (
        <mesh key={`tag${i}`} ref={(m) => void (tagMesh.current[i] = m)} renderOrder={6} visible={false}>
          <planeGeometry args={[3, 0.94]} />
          <meshBasicMaterial map={tagTex[i]} transparent depthWrite={false} fog={false} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendtag'} />
        </mesh>
      ))}
      <mesh ref={haze} renderOrder={-9}>
        <cylinderGeometry args={[148, 148, 260, 32, 1, true]} />
        <meshBasicMaterial map={hazeTex} color={skin.fog} side={THREE.BackSide} transparent depthWrite={false} fog={false} />
      </mesh>
      {skin.homeLook && art.homeBackdrop && tex[art.homeBackdrop] ? (
        <group ref={panelRef}>
          {/* the painted far view (cliffs with falls, bridge, clouds, Jupiter): ahead of the start, and twice more round the planet (one mirrored) so every direction has a backdrop */}
          {(skin.sphere?.simple ? [0, 1, 2, 3, 4].map((i) => [Math.PI - 0.78 + i * 1.26, 1.5, i % 2 ? -1 : 1, [0, -12, 8, -6, 12][i]]) : [[Math.PI - 0.5, 1.0, 1, 0]]).map(([t0, len, flip, dy], i) => (
            <mesh key={i} position={[0, dy, 0]} scale={[flip, 1, 1]} renderOrder={-9}>
              <cylinderGeometry args={[148, 148, 250, 28, 1, true, flip < 0 ? -(t0 + len) : t0, len]} />
              <meshBasicMaterial map={tex[art.homeBackdrop!]} color={['#ffffff', '#e8e0f0', '#d8d0e8', '#f0e8f4', '#e0d8ee'][i] ?? '#ffffff'} side={THREE.DoubleSide} transparent depthWrite={false} fog={false} />
            </mesh>
          ))}
        </group>
      ) : null}
      {skin.homeLook ? (art.skyCards ?? []).map((sc, i) => tex[sc.src] ? (
        <mesh key={sc.src} ref={(m) => void (skyRefs.current[i] = m)} renderOrder={-10}>
          <planeGeometry args={[sc.size * sc.aspect, sc.size]} />
          <meshBasicMaterial map={tex[sc.src]} transparent alphaTest={0.02} depthWrite={false} fog={false} side={THREE.DoubleSide} />
        </mesh>
      ) : null) : null}
      {skin.homeLook && plazaMap ? (
        <group ref={plazaRef}>
          {GARDEN ? (
            <>
              {skin.sphere?.tray ? <TrayRim R={GARDEN} motifs={44} /> : null}
              {skin.sphere?.tray ? null : <>
              {/* the meadow's natural edge: a grass lip over a layered earthen cliff that drops into the sea of clouds, a hedge bank inside it */}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.3, 0]} renderOrder={-3}>
                <torusGeometry args={[GARDEN + 0.6, 1.9, 14, 200]} />
                <meshBasicMaterial color="#86a65c" onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendrim'} />
              </mesh>
              <mesh position={[0, -4.2, 0]} renderOrder={-3}>
                <cylinderGeometry args={[GARDEN + 1.6, GARDEN + 2.6, 9, 200, 3, true]} />
                <meshBasicMaterial color="#a98760" side={THREE.DoubleSide} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendwall'} />
              </mesh>
              <mesh position={[0, -13.5, 0]} renderOrder={-3}>
                <cylinderGeometry args={[GARDEN + 2.6, GARDEN + 1.4, 10, 200, 3, true]} />
                <meshBasicMaterial color="#8a6a49" side={THREE.DoubleSide} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendwall2'} />
              </mesh>
              <instancedMesh
                args={[undefined, undefined, 72]}
                renderOrder={-2}
                frustumCulled={false}
                ref={(im) => {
                  if (!im) return;
                  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
                  const greens = ['#5f8a42', '#6f9a4c', '#547c3a'];
                  let n = 0;
                  for (let i = 0; i < 72; i++) {
                    const a2 = (i / 72) * Math.PI * 2 + 0.03;
                    if (Math.abs(Math.atan2(Math.sin(a2 - GATE_A), Math.cos(a2 - GATE_A))) < 0.2) continue; // the gap at the gate
                    q.setFromAxisAngle(AXIS_Z, 0);
                    v.set(Math.cos(a2) * (GARDEN - 2.6), 0.9, Math.sin(a2) * (GARDEN - 2.6));
                    sc.set(2.3 + (i % 3) * 0.3, 1.5 + (i % 2) * 0.3, 2.3 + (i % 3) * 0.3);
                    mm.compose(v, q, sc);
                    im.setMatrixAt(n, mm);
                    im.setColorAt(n, col.set(greens[i % 3]));
                    n++;
                  }
                  im.count = n;
                  im.instanceMatrix.needsUpdate = true;
                  if (im.instanceColor) im.instanceColor.needsUpdate = true;
                }}
              >
                <icosahedronGeometry args={[1, 1]} />
                <meshBasicMaterial color="#ffffff" onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendhedge'} />
              </instancedMesh>
              </>}
              {/* the gate: an arch of cream-grey stone at the rim (high contrast against the sky) with stepping stones climbing out */}
              {!skin.sphere?.tray ? <group position={[Math.cos(GATE_A) * (GARDEN + 0.2), 1.4, Math.sin(GATE_A) * (GARDEN + 0.2)]} rotation={[0, -GATE_A + Math.PI / 2, 0]} scale={[1.8, 1.8, 1.8]}>
                <mesh rotation={[0, 0, 0]} position={[0, 4.1, 0]} renderOrder={-2}>
                  <torusGeometry args={[3.1, 0.7, 12, 28, Math.PI]} />
                  <meshBasicMaterial color="#8d8272" onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendgate'} />
                </mesh>
                {[-3.1, 3.1].map((x) => (
                  <mesh key={x} position={[x, 2, 0]} renderOrder={-2}>
                    <cylinderGeometry args={[0.75, 0.9, 4.2, 12]} />
                    <meshBasicMaterial color="#8d8272" onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendgate2'} />
                  </mesh>
                ))}
                {[0, 1, 2, 3, 4].map((i) => (
                  <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[Math.sin(i * 1.3) * 0.9, 0.35 + i * 0.5, -(3.5 + i * 3.1)]} renderOrder={-2}>
                    <circleGeometry args={[1.5 - i * 0.12, 20]} />
                    <meshBasicMaterial color="#cfc3aa" onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendstep'} />
                  </mesh>
                ))}
              </group> : null}
            </>
          ) : null}
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={-4}>
            <planeGeometry args={[PLAZA_R * 2, PLAZA_R * 2, GARDEN ? 72 : 40, GARDEN ? 72 : 40]} />
            <meshBasicMaterial map={GARDEN && gardenMap ? gardenMap : plazaMap} alphaMap={plazaAlpha} transparent depthWrite={false} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendplaza'} />
          </mesh>
        </group>
      ) : null}
      {ISLANDS.map((isl, i) => (
        <group key={`isl${i}`} ref={(g) => void (islandRefs.current[i] = g)} visible={false}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={-4}>
            <planeGeometry args={[isl.r * 2 + 2, isl.r * 2 + 2, 44, 44]} />
            <meshBasicMaterial map={islandMaps[i] ?? plazaMap} alphaMap={plazaAlpha} transparent depthWrite={false} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendplaza'} />
          </mesh>
          <TrayRim R={isl.r} motifs={26} />
        </group>
      ))}
      {ISLANDS.length ? (
        <instancedMesh ref={stonesRef} args={[undefined, undefined, ISLANDS.length * 6]} renderOrder={-3} frustumCulled={false}>
          <circleGeometry args={[1.6, 18]} />
          <meshBasicMaterial color="#cfc3aa" side={THREE.DoubleSide} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendstep2'} />
        </instancedMesh>
      ) : null}
      {backTex ? (
        <mesh ref={pano} renderOrder={-10}>
          <cylinderGeometry args={[150, 150, 128, 48, 1, true]} />
          <meshBasicMaterial ref={panoMat} map={backTex} alphaMap={panoAlpha} side={THREE.BackSide} fog={false} depthWrite={false} transparent />
        </mesh>
      ) : null}
      {/* the forest floor: a big grid wrapped onto the planet by the shared bend; fog fades it into the haze */}
      <mesh ref={groundRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-5} visible={!GARDEN}>
        <planeGeometry args={[(FAR + 60) * 2, (FAR + 60) * 2, terrainCfg ? 100 : 72, terrainCfg ? 100 : 72]} />
        <meshBasicMaterial map={ground} onBeforeCompile={terrainCompile ?? groundCompile} customProgramCacheKey={() => (terrainCompile ? 'terrain1' : 'paintg')} />
      </mesh>
      {skin.homeLook && tex[TREE_HOME_SRC] ? (
        <instancedMesh ref={farCard} args={[cardGeo, undefined, 8]} frustumCulled={false} renderOrder={-4}>
          <meshBasicMaterial map={tex[TREE_HOME_SRC]} transparent alphaTest={0.04} side={THREE.DoubleSide} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendfc'} />
        </instancedMesh>
      ) : null}
      {models[0] && !(skin.homeLook && tex[TREE_HOME_SRC]) ? (
        <instancedMesh ref={farTree} args={[models[0]!.geo, undefined, 8]} frustumCulled={false} renderOrder={-4}>
          <meshBasicMaterial map={models[0]!.map ?? undefined} color={hazeTree} fog={false} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendf'} />
        </instancedMesh>
      ) : null}
      {(art.models ?? []).map((u, i) => {
        const part = models[i];
        if (!part) return null;
        return (
          <instancedMesh key={u} ref={(m) => void (modelRefs.current[i] = m)} args={[part.geo, undefined, caps.models[i] ?? 60]} frustumCulled={false}>
            <meshBasicMaterial map={part.map ?? undefined} side={THREE.DoubleSide} onBeforeCompile={paintCompile} customProgramCacheKey={() => 'paintm'} />
          </instancedMesh>
        );
      })}
      {!lo ? (art.models ?? []).map((u, i) => {
        const part = models[i];
        if (!part) return null;
        return <instancedMesh key={`h${u}`} ref={(m) => void (hullRefs.current[i] = m)} args={[part.geo, inkHull, HULL_MAX]} frustumCulled={false} />;
      }) : null}
      {cards.map((c, k) => (
        <instancedMesh key={c.src} ref={(m) => void (decorRefs.current[k] = m)} args={[undefined, undefined, caps.cards[k] ?? 40]} frustumCulled={false} visible={!(lo && c.opacity)}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex[c.src]} transparent alphaTest={0.04} opacity={c.opacity ?? 1} depthWrite={!c.opacity} side={THREE.DoubleSide} visible={!!tex[c.src]} fog={!c.noFog} onBeforeCompile={bendPatch} customProgramCacheKey={() => (c.noFog ? 'bendnf' : 'bendc')} />
        </instancedMesh>
      ))}
      {brushTex && !skin.sphere!.simple ? (
        <instancedMesh ref={shafts} args={[undefined, undefined, lo ? 7 : 14]} renderOrder={6} frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={brushTex} color="#fff0b4" transparent opacity={0.13} depthWrite={false} side={THREE.DoubleSide} onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bends'} />
        </instancedMesh>
      ) : null}
      {useA && strokeGeo && strokeMat ? (
        <>
          <instancedMesh ref={coreRef} args={[undefined, undefined, STROKE_NEAR_MAX + STROKE_FAR_MAX]} frustumCulled={false}>
            <primitive object={coreGeo} attach="geometry" />
            <meshBasicMaterial vertexColors onBeforeCompile={bendPatch} customProgramCacheKey={() => 'bendcore2'} />
          </instancedMesh>
          <instancedMesh ref={(m) => { strokeNear.current = m; if (m && !m.instanceColor) m.setColorAt(0, tmp.c.setRGB(0.5, 0.5, 0.5)); }} args={[strokeGeo.near, strokeMat, STROKE_NEAR_MAX]} frustumCulled={false} />
          {fineGeos.map((g, i) => (
            <instancedMesh key={`fl${i}`} ref={(m) => { fineRefs.current[i] = m; if (m && !m.instanceColor) m.setColorAt(0, tmp.c.setRGB(0.5, 0.5, 0.5)); }} args={[g, strokeMat, 8]} frustumCulled={false} />
          ))}
          <instancedMesh ref={(m) => { strokeFar.current = m; if (m && !m.instanceColor) m.setColorAt(0, tmp.c.setRGB(0.5, 0.5, 0.5)); }} args={[strokeGeo.far, strokeMat, STROKE_FAR_MAX]} frustumCulled={false} />
        </>
      ) : null}
      {Array.from({ length: NS }, (_, i) => (
        <group key={i} ref={(g) => void (slotG.current[i] = g)} visible={false}>
          <primitive object={creatureAv[i].object} />
          <group ref={(g) => void (slotStory.current[i] = g)} visible={false}>
            {wingsReady ? (
              <>
                <mesh ref={(m) => void (slotWL.current[i] = m)} position={[-1.25, 0.5, -0.05]} scale={[1.2, 2.6, 1]} renderOrder={2}>
                  <planeGeometry args={[1, 1]} />
                  <meshBasicMaterial map={wingTex!.l} transparent alphaTest={0.04} side={THREE.DoubleSide} />
                </mesh>
                <mesh ref={(m) => void (slotWR.current[i] = m)} position={[1.25, 0.5, -0.05]} scale={[1.2, 2.6, 1]} renderOrder={2}>
                  <planeGeometry args={[1, 1]} />
                  <meshBasicMaterial map={wingTex!.r} transparent alphaTest={0.04} side={THREE.DoubleSide} />
                </mesh>
              </>
            ) : null}
            <mesh renderOrder={3}>
              <planeGeometry args={[2.1, 2.1]} />
              <meshBasicMaterial map={wFrame} transparent alphaTest={0.04} visible={!!wFrame} />
            </mesh>
            <mesh ref={(m) => void (slotArt.current[i] = m)} position={[0, 0, 0.01]} renderOrder={3}>
              <planeGeometry args={[1.45, 1.45]} />
              <meshBasicMaterial transparent alphaTest={0.04} />
            </mesh>
          </group>
        </group>
      ))}
      {Array.from({ length: MYW }, (_, i) => (
        <group key={`my${i}`} ref={(g) => void (myG.current[i] = g)} visible={false}>
          <mesh renderOrder={3}><planeGeometry args={[1.5, 1.5]} /><meshBasicMaterial map={wFrame} transparent alphaTest={0.04} side={THREE.DoubleSide} visible={!!wFrame} onBeforeCompile={bendPatch} /></mesh>
          <mesh ref={(m) => void (myArt.current[i] = m)} position={[0, 0, 0.01]} renderOrder={3}><planeGeometry args={[1.04, 1.04]} /><meshBasicMaterial transparent alphaTest={0.04} side={THREE.DoubleSide} onBeforeCompile={bendPatch} /></mesh>
        </group>
      ))}
      <group ref={absorbG} visible={false}>
        <mesh renderOrder={4}><planeGeometry args={[2.0, 2.0]} /><meshBasicMaterial map={absorbFrameTex} transparent alphaTest={0.04} fog={false} visible={!!absorbFrameTex} /></mesh>
        <mesh ref={absorbArt} position={[0, 0, 0.02]} renderOrder={4}><planeGeometry args={[1.38, 1.38]} /><meshBasicMaterial transparent alphaTest={0.04} fog={false} /></mesh>
      </group>
      <group ref={me}>
        <primitive object={player.object} />
      </group>
      <group ref={bl}>
        <mesh ref={blClosed} renderOrder={4}>
          <planeGeometry args={[0.95, 0.95]} />
          <meshBasicMaterial map={tex['/ui/bluena/orb-closed.webp']} transparent alphaTest={0.05} fog={false} visible={!!tex['/ui/bluena/orb-closed.webp']} />
        </mesh>
        <mesh ref={blOpen} renderOrder={4} visible={false}>
          <planeGeometry args={[1.1, 1.1]} />
          <meshBasicMaterial map={tex['/ui/bluena/orb-open.webp']} transparent alphaTest={0.05} fog={false} />
        </mesh>
      </group>
      {brushTex ? (
        <>
          <instancedMesh ref={swirlBrush} args={[undefined, undefined, 24]} renderOrder={5} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={brushTex} transparent depthWrite={false} fog={false} />
          </instancedMesh>
          <instancedMesh ref={lines} args={[undefined, undefined, 22]} renderOrder={7} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={brushTex} transparent depthWrite={false} depthTest={false} fog={false} opacity={0.55} side={THREE.DoubleSide} />
          </instancedMesh>
          <instancedMesh ref={burst} args={[undefined, undefined, 36]} renderOrder={5} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={brushTex} transparent depthWrite={false} fog={false} side={THREE.DoubleSide} />
          </instancedMesh>
        </>
      ) : null}
      <instancedMesh ref={trail} args={[undefined, undefined, 36]} renderOrder={1} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={dab} color={robeColour} transparent depthWrite={false} opacity={0.55} />
      </instancedMesh>
      {homeCard ? <instancedMesh ref={homeCardRef} args={[homeCard.geo, homeCard.mat, 2]} frustumCulled={false} /> : null}
      {fx ? (
        <>
          <mesh ref={swirl} renderOrder={-11} frustumCulled={false}>
            <sphereGeometry args={[135, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <primitive object={fx.sky} attach="material" />
          </mesh>
          <instancedMesh ref={petals} args={[undefined, undefined, 56]} frustumCulled={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={fx.petal} transparent alphaTest={0.2} depthWrite={false} side={THREE.DoubleSide} />
          </instancedMesh>
          <instancedMesh ref={birds} args={[undefined, undefined, 9]} frustumCulled={false}>
            <planeGeometry args={[1, 0.5]} />
            <meshBasicMaterial map={fx.bird} color="#2a2f66" transparent alphaTest={0.2} depthWrite={false} side={THREE.DoubleSide} />
          </instancedMesh>
          <instancedMesh ref={mist} args={[undefined, undefined, 16]} frustumCulled={false} renderOrder={2}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={fx.mist} color="#f4dfc0" transparent opacity={0.4} depthWrite={false} side={THREE.DoubleSide} />
          </instancedMesh>
        </>
      ) : null}
      <instancedMesh ref={motes} args={[undefined, undefined, lo ? 14 : 44]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={dab} color="#fff3c4" transparent depthWrite={false} opacity={0.75} />
      </instancedMesh>
    </>
  );
}

const ROBE_HEX: Record<string, string> = { crimson: '#c0453a', teal: '#2f8c8a', cobalt: '#3a5fb0', violet: '#7a54b0', emerald: '#3f8f5a', amber: '#d08a2c', rose: '#d0708c', silver: '#9aa3ad', auto: '#c0453a' };

/**
 * The painterly screen pass (lab ?foliage=…b): the frame is rendered to a target and redrawn through a Kuwahara-style filter (flat patches
 * with kept edges, like oil paint). Adaptive: half-ish resolution from detail 1, skipped at detail 2 (the plain frame is drawn instead).
 */
function PostPass() {
  const { gl, scene, camera } = useThree();
  const world = useMemo(() => { try { const w = new URLSearchParams(window.location.search).get('world'); return w === 'w1' ? 1 : w === 'w4' ? 2 : 0; } catch { return 0; } }, []);
  const rt = useMemo(() => {
    const r = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true, samples: 0 });
    if (world) { r.depthTexture = new THREE.DepthTexture(4, 4); r.depthTexture.type = THREE.UnsignedIntType; }
    return r;
  }, [world]);
  const mat = useMemo(() => { const m = makeKuwahara(); try { const lk = new URLSearchParams(window.location.search).get('look') ?? 'all'; if (lk !== 'all' && lk !== 'c') m.uniforms.uPaper.value = 0; } catch { /* ssr */ } return m; }, []);
  const quad = useMemo(() => {
    const sc = new THREE.Scene();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    m.frustumCulled = false;
    sc.add(m);
    return sc;
  }, [mat]);
  const cam = useMemo(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), []);
  const sz = useMemo(() => new THREE.Vector2(), []);
  useEffect(() => { rt.texture.colorSpace = THREE.SRGBColorSpace; return () => { rt.dispose(); mat.dispose(); quad.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }; }, [rt, mat, quad]);
  useFrame(() => {
    if (PAINT.detail >= 2) {
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      return;
    }
    gl.getDrawingBufferSize(sz);
    const k = PAINT.detail >= 1 ? 0.6 : 1;
    const w = Math.max(2, Math.round(sz.x * k)), h = Math.max(2, Math.round(sz.y * k));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    gl.setRenderTarget(rt);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    mat.uniforms.tx.value = rt.texture;
    if (world) {
      mat.uniforms.uWorld.value = world;
      mat.uniforms.uDepth.value = rt.depthTexture;
      const pc = camera as THREE.PerspectiveCamera;
      mat.uniforms.uNF.value.set(pc.near, pc.far);
      mat.uniforms.uAnchor.value.set(PAINT.anchor.value.x, PAINT.anchor.value.y, 0.11);
    }
    mat.uniforms.px.value.set(1.15 / w, 1.15 / h);
    gl.render(quad, cam);
  }, 1);
  return null;
}

/** pause the whole canvas while the tab is hidden */
function PauseWhenHidden({ paused }: { paused: boolean }) {
  const { setFrameloop } = useThree();
  useEffect(() => {
    const on = () => setFrameloop(document.hidden || paused ? 'never' : 'always');
    on();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [setFrameloop, paused]);
  return null;
}

export const SphereCanvas = memo(function SphereCanvas({ skin, st, inp, works, robe, quality, mini, calm, paused, onView, avatars }: { skin: TripSkin; st: SphereTripState; inp: { current: TripInput }; works: string[]; robe: string; quality: 'hi' | 'lo'; mini: number; calm: boolean; paused: boolean; onView: (v: TripView) => void; avatars?: AvatarProvider }) {
  const dpr: [number, number] = quality === 'hi' ? [0.5, 2] : [0.5, 1];
  const treeApi = useRef<TreeApi | null>(null);
  // ?trees=mix: five tree sets (one per look); a tap goes to whichever set has a tree under the finger
  const mixApis = useMemo(() => MIX_ORDER.map(() => ({ current: null as TreeApi | null })), []);
  useEffect(() => {
    if (treeLook() !== 'mix') return;
    treeApi.current = { pickTree: (x, y) => { for (const a of mixApis) { const r = a.current?.pickTree(x, y); if (r != null) return r; } return null; } };
  }, [mixApis]);
  return (
    <Canvas flat dpr={dpr} gl={{ antialias: quality === 'hi', alpha: false, powerPreference: 'high-performance' }} camera={{ fov: 55, near: 0.1, far: 440 }} style={{ position: 'absolute', inset: 0, touchAction: 'none' }}>
      <PauseWhenHidden paused={paused} />
      {(skin.foliage ?? '').includes('b') && quality === 'hi' ? <PostPass /> : null}
      <World skin={skin} st={st} inp={inp} works={works} robe={robe} mini={mini} lo={quality === 'lo'} calm={calm} onView={onView} avatars={avatars} treeApi={treeApi} />
      {skin.sphere?.simple && !skin.sphere?.garden && lookHas('a') ? <PaintedGrove st={st} skin={skin} /> : null}
      {skin.sphere?.simple ? (
        treeLook() === 'mix' ? (
          MIX_ORDER.map((lk, k) => <CategoryTrees key={`mix${k}`} st={st} skin={skin} lo={quality === 'lo'} treeApi={mixApis[k]} look={lk} slot={{ k, n: MIX_ORDER.length }} />)
        ) : (
          <CategoryTrees st={st} skin={skin} lo={quality === 'lo'} treeApi={treeApi} look={treeLook() as TreeLook} />
        )
      ) : null}
    </Canvas>
  );
});
