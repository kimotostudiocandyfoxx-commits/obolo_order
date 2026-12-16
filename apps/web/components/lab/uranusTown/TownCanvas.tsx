'use client';

import { Clone, useGLTF, useTexture } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { BEND, BEND_GLSL, bend, bendCompile } from './bend';
import {
  CAM_BACK,
  CAM_UP,
  CULL_D,
  HOME,
  MAX_SHOPS_SHOWN,
  SHOP_H,
  along,
  planet,
  bendPoint,
  right,
  unbendGround,
  type Quality,
  type TownLayout,
  type TownScene,
} from './townScene';
import { CELL, FOUNTAIN_R, configureFronts, decorNear, doorOf, fountainsNear, identityOf, nearDoor, shopByKey, shopsNear, type Decor } from './townWorld';

/**
 * The sky town on a small planet, drawn with React Three Fiber + drei (client 2026-12-16: 3D only for special outings —
 * this file and three.js load when you enter the town and are disposed when you leave; design/spec/uranus-town.md).
 *
 * v2: the town is laid out flat and every vertex is wrapped onto a sphere around the walker (bend.ts), so the ground
 * falls away on all sides and only the nearest shops stand above the horizon. Shops are real 3D shells (a box body and
 * a gable roof textured from the painted front's own edges, ink edges) with the painted front on their face. You walk as
 * a 3D figure (the KIMORIN-style hood member, painted texture, robe recoloured, a procedural walk). Painted parts stay
 * unlit, sRGB textures, no tone mapping (`flat`), the output encoded once.
 */
export type World = { t: number; dt: number; x: number; z: number; bob: number; yaw: number; speed: number; hold: boolean; shown: number; auto: number | null };
export type Robe = { hue: number; sat: number; val: number } | null;

const url = (base: string, src: string) => (src.startsWith('/') ? src : `${base}/${src}`);
/** set once: this runs again on every React re-render, and a needless `needsUpdate` would upload every picture again */
const srgb = (t: THREE.Texture, aniso: number) => {
  if (t.colorSpace === THREE.SRGBColorSpace && t.anisotropy === aniso) return t;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
};
/** a small seeded random, so the town is the same every visit */
const seeded = (s0: number) => () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);
const INK = '#3b2140';

/** a painted cut-out standing on the ground: its foot at y = 0 */
function Card({ map, aspect, h, opacity, depthWrite = true, alphaTest = 0.35, matRef }: { map: THREE.Texture; aspect: number; h: number; opacity?: number; depthWrite?: boolean; alphaTest?: number; matRef?: RefObject<THREE.MeshBasicMaterial | null> }) {
  return (
    <mesh position={[0, h / 2, 0]} frustumCulled={false}>
      <planeGeometry args={[h * aspect, h]} />
      <meshBasicMaterial ref={matRef} map={map} transparent alphaTest={alphaTest} depthWrite={depthWrite} opacity={opacity ?? 1} side={THREE.DoubleSide} onBeforeCompile={bendCompile} />
    </mesh>
  );
}

/**
 * The ground: one endless paved plane that follows the walker in whole paving tiles (so the stones stay where they are),
 * no edge and no curb. Far paving is blended into its own blurred average (no smeared stripes where the ground meets the
 * horizon at a strong lens), and every few stones get a slightly different tone so the paving does not repeat.
 */
function Ground({ floor, hi, world }: { floor: THREE.Texture; hi: boolean; world: RefObject<World> }) {
  const TILE = 1.7;
  const N = 88;
  const S = TILE * N;
  const tex = useMemo(() => {
    const t = floor.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(N, N);
    t.needsUpdate = true;
    return t;
  }, [floor]);
  useEffect(() => () => tex.dispose(), [tex]);
  const seg = hi ? 110 : 80;
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const { x, z } = world.current;
    m.position.set(Math.round(x / TILE) * TILE, 0, Math.round(z / TILE) * TILE);
  });
  const top = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ map: tex });
    m.onBeforeCompile = (sh) => {
      bendCompile(sh);
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vFlat;\nvoid main() {').replace('vec4 mvPosition = viewMatrix * bwp;', 'vFlat = (modelMatrix * vec4( transformed, 1.0 )).xz;\nvec4 mvPosition = viewMatrix * bwp;');
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', `varying vec2 vFlat;\nuniform vec3 uBendC;\nfloat h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nvoid main() {`)
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float dc = length(vFlat - uBendC.xz);
          vec4 far = texture2D(map, vMapUv, 7.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, far.rgb, smoothstep(9.0, 26.0, dc));
          // a broad patchwork of tone (about every 5 stones) and a little warmth that drifts, painted not printed
          vec2 pc = floor(vFlat / 5.1);
          float tone = h21(pc) - 0.5;
          float soft = h21(floor(vFlat / 1.7)) - 0.5;
          diffuseColor.rgb *= 1.0 + tone * 0.075 + soft * 0.035;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.03, 0.99, 0.96), step(0.62, h21(pc + 7.0)));`,
        );
    };
    m.customProgramCacheKey = () => 'ground-endless';
    return m;
  }, [tex]);
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} frustumCulled={false}>
      <planeGeometry args={[S, S, seg, seg]} />
      <primitive object={top} attach="material" />
    </mesh>
  );
}

/** the sky panorama: far ahead of the camera, its horizon on the eye line; turns with the camera, never bent */
function Sky({ map }: { map: THREE.Texture }) {
  const ref = useRef<THREE.Mesh>(null);
  const f = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const m = ref.current;
    if (!m) return;
    const cam = camera as THREE.PerspectiveCamera;
    const D = 120;
    const sh = 2 * D * Math.tan(((cam.fov / 2) * Math.PI) / 180) * 1.6;
    m.scale.set(sh * 1.6, sh, 1);
    cam.getWorldDirection(f);
    f.y = 0;
    f.normalize();
    m.position.set(cam.position.x + f.x * D, cam.position.y + sh * 0.02, cam.position.z + f.z * D);
    m.lookAt(cam.position.x, m.position.y, cam.position.z);
  });
  return (
    <mesh ref={ref} renderOrder={-10} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={map} fog={false} depthWrite={false} />
    </mesh>
  );
}

/** a card that always turns to the camera round its upright axis (minis, the fountain, clouds) */
function useFaceCamera(refs: RefObject<(THREE.Group | null)[]>) {
  useFrame(({ camera }) => {
    for (const g of refs.current) if (g) g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
  });
}

/** the modeller's shop buildings in apps/web/public/models3d/uranus (manifest.json) */
const MODEL_SHOPS = [{ file: 'shop-A.glb' }, { file: 'shop-B.glb' }, { file: 'shop-C.glb' }];
const WRAP = 76;
/** a offset folded into -WRAP/2..WRAP/2 (things that repeat round the walker) */
const wrap = (d: number) => ((((d + WRAP / 2) % WRAP) + WRAP) % WRAP) - WRAP / 2;

/** the sea of clouds round the planet, drifting (they wrap with the planet, so they hang below its rim) */
function Clouds({ maps, lay, hi, world }: { maps: THREE.Texture[]; lay: TownLayout; hi: boolean; world: RefObject<World> }) {
  const list = useMemo(() => {
    const rnd = seeded(11);
    return Array.from({ length: hi ? 22 : 12 }, (_, k) => {
      const ci = k % lay.clouds.length;
      const s = 3 + rnd() * 4;
      const a = rnd() * Math.PI * 2;
      const r = 8 + rnd() * 30;
      return { ci, s, x: Math.sin(a) * r, z: -Math.cos(a) * r, y: -2.6 - s * 0.4 - rnd() * 1.2, d: 0.05 + rnd() * 0.1 };
    });
  }, [hi, lay.clouds.length]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFaceCamera(refs);
  useFrame(() => {
    const { t, x, z } = world.current;
    list.forEach((c, i) => {
      const g = refs.current[i];
      if (!g) return;
      // the sea is endless: each cloud repeats every WRAP units, so there is always one near wherever you walk
      const cx = x + wrap(c.x - x);
      const cz = z + wrap(c.z - z);
      g.position.set(cx + Math.sin(t * c.d + c.s) * 0.8, c.y, cz);
      // past the planet's rim a cloud is out of sight anyway: not drawn
      g.visible = Math.hypot(cx - x, cz - z) < planet.R * 1.45;
    });
  });
  return (
    <>
      {list.map((c, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} renderOrder={-5}>
          <Card map={maps[c.ci]} aspect={lay.clouds[c.ci].aspect} h={c.s} opacity={0.95} depthWrite={false} alphaTest={0} />
        </group>
      ))}
    </>
  );
}

/** balloons over the town (the home lab's painted balloon model, unlit) */
function Balloons({ hi, world }: { hi: boolean; world: RefObject<World> }) {
  const { scene: src } = useGLTF('/lab/uranus3d/smallballoon.glb');
  const { proto, size } = useMemo(() => {
    const p = src.clone(true);
    p.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const old = mesh.material as THREE.MeshStandardMaterial;
      if (old.map) old.map.colorSpace = THREE.SRGBColorSpace;
      mesh.material = bend(new THREE.MeshBasicMaterial({ map: old.map ?? null, color: new THREE.Color(1.08, 1.04, 1.02) }));
      mesh.frustumCulled = false;
    });
    const box = new THREE.Box3().setFromObject(p);
    p.position.sub(box.getCenter(new THREE.Vector3()));
    return { proto: p, size: box.getSize(new THREE.Vector3()) };
  }, [src]);
  const list = useMemo(() => {
    const rnd = seeded(23);
    return Array.from({ length: hi ? 6 : 3 }, () => {
      const sc = (1.2 + rnd() * 1.2) / size.y;
      const a = rnd() * Math.PI * 2;
      const r = 6 + rnd() * 16;
      return { sc, x: Math.sin(a) * r, z: -Math.cos(a) * r, y: 7 + rnd() * 6, ph: rnd() * 6 };
    });
  }, [hi, size.y]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const { t, x, z } = world.current;
    list.forEach((b, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.position.set(x + wrap(b.x - x) + Math.sin(t * 0.15 + b.ph) * 0.6, b.y + Math.sin(t * 0.5 + b.ph) * 0.25, z + wrap(b.z - z));
      g.rotation.set(0.04 * Math.sin(t * 0.4 + b.ph), t * 0.12 + b.ph, 0);
    });
  });
  return (
    <>
      {list.map((b, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} scale={b.sc}>
          <Clone object={proto} />
        </group>
      ))}
    </>
  );
}

/** other shoppers strolling in the plaza (painted minis, whole sprites, on slow circles) */
function Strollers({ maps, lay, hi, world }: { maps: THREE.Texture[]; lay: TownLayout; hi: boolean; world: RefObject<World> }) {
  const list = useMemo(() => {
    const rnd = seeded(5);
    return Array.from({ length: hi ? 6 : 4 }, (_, k) => ({ mi: (k * 3 + 2) % lay.minis.length, r: 3 + (k % 3) * 1.3, a: (k / 6) * Math.PI * 2, v: (k % 2 ? 1 : -1) * (0.09 + rnd() * 0.06), ph: rnd() * 6 }));
  }, [hi, lay.minis.length]);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const mats = useRef(list.map(() => ({ current: null as THREE.MeshBasicMaterial | null })));
  useFaceCamera(groups);
  useFrame(({ camera }) => {
    const { t, dt, x: wx, z: wz } = world.current;
    // they stroll round the nearest plaza's fountain (none near: nobody about)
    const fo = fountainsNear(wx, wz, 20)[0];
    list.forEach((s, i) => {
      const g = groups.current[i];
      if (!g) return;
      if (!fo) {
        g.visible = false;
        return;
      }
      s.a += s.v * dt;
      const sx = fo[0] + Math.sin(s.a) * s.r;
      const sz = fo[1] - Math.cos(s.a) * s.r;
      g.position.set(sx, 0.05 * Math.abs(Math.sin(t * 5 + s.ph)), sz);
      // a shopper the camera comes close to steps out of the way (fades), never filling the screen
      const dc = Math.hypot(sx - camera.position.x, sz - camera.position.z);
      const op = Math.max(0, Math.min(1, (dc - 4.4) / 1.6));
      const m = mats.current[i].current;
      if (m) {
        m.alphaTest = op < 1 ? 0.02 : 0.35;
        m.opacity = op;
      }
      g.visible = op > 0.02;
    });
  });
  return (
    <>
      {list.map((s, i) => (
        <group key={i} ref={(g) => void (groups.current[i] = g)}>
          <Card map={maps[s.mi]} aspect={lay.minis[s.mi].aspect} h={0.95} matRef={mats.current[i]} />
        </group>
      ))}
    </>
  );
}

/**
 * The body behind a painted front, measured once from the picture's own alpha: the wall's columns (where the lower
 * half is solid), the wall's top, and the roof's top, plus the roof's own colour (the solid pixels above the wall). The
 * shell is textured from a "skin" made of the front itself (side walls and back from wide bands of its wall, so they
 * read as side facades of the same painted building) and a roof swatch in the roof's colour with a few brush strokes;
 * shaded by vertex colour (three steps), with ink edges.
 */
type Shell = { wl: number; wr: number; wt: number; rt: number; skin: THREE.CanvasTexture; su: number };
const SKIN_W = 512;
const SWATCH = 48;
function measureFront(img: CanvasImageSource & { width: number; height: number }): Shell {
  const W = 96;
  const H = Math.max(8, Math.round((W * img.height) / img.width));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, W, H);
  const a = g.getImageData(0, 0, W, H).data;
  const A = (x: number, y: number) => a[(y * W + x) * 4 + 3] / 255;
  const lo = Math.floor(H * 0.5);
  const hi = Math.floor(H * 0.92);
  const solidCol = (x: number) => {
    let s = 0;
    for (let y = lo; y < hi; y++) s += A(x, y) > 0.6 ? 1 : 0;
    return s / (hi - lo) > 0.85;
  };
  let wl = 0;
  while (wl < W - 1 && !solidCol(wl)) wl++;
  let wr = W - 1;
  while (wr > wl && !solidCol(wr)) wr--;
  let wt = lo;
  for (let y = 0; y < H * 0.6; y++) {
    let s = 0;
    for (let x = wl; x <= wr; x++) s += A(x, y) > 0.6 ? 1 : 0;
    if (s / (wr - wl + 1) > 0.9) {
      wt = y;
      break;
    }
  }
  let rt = 0;
  for (let y = 0; y < H; y++) {
    let s = 0;
    for (let x = 0; x < W; x++) s += A(x, y) > 0.6 ? 1 : 0;
    if (s > 2) {
      rt = y;
      break;
    }
  }
  // the roof's colour: the solid pixels above the wall (or the wall's top band when there are none)
  let r = 0;
  let gg = 0;
  let b = 0;
  let n = 0;
  const band = wt - rt > 3 ? [rt, wt] : [wt, Math.min(H, wt + 4)];
  for (let y = band[0]; y < band[1]; y++)
    for (let x = wl; x <= wr; x++) {
      const k = (y * W + x) * 4;
      if (a[k + 3] < 240) continue;
      r += a[k];
      gg += a[k + 1];
      b += a[k + 2];
      n++;
    }
  const rc = n ? [r / n, gg / n, b / n] : [196, 120, 130];
  // the skin: the front, then the roof swatch at its right
  const Hs = Math.round((SKIN_W * img.height) / img.width);
  const sk = document.createElement('canvas');
  sk.width = SKIN_W + SWATCH;
  sk.height = Hs;
  const s2 = sk.getContext('2d')!;
  s2.drawImage(img, 0, 0, SKIN_W, Hs);
  const col = (m: number) => `rgb(${Math.round(rc[0] * m)},${Math.round(rc[1] * m)},${Math.round(rc[2] * m)})`;
  s2.fillStyle = col(0.92);
  s2.fillRect(SKIN_W, 0, SWATCH, Hs);
  // a few soft strokes, so the roof is painted rather than flat
  const rnd = seeded(7 + Math.round(rc[0]));
  for (let k = 0; k < 40; k++) {
    s2.strokeStyle = col(0.8 + rnd() * 0.3);
    s2.globalAlpha = 0.5;
    s2.lineWidth = 2 + rnd() * 4;
    const y = rnd() * Hs;
    s2.beginPath();
    s2.moveTo(SKIN_W, y);
    s2.lineTo(SKIN_W + SWATCH, y + (rnd() - 0.5) * 12);
    s2.stroke();
  }
  const skin = new THREE.CanvasTexture(sk);
  skin.colorSpace = THREE.SRGBColorSpace;
  skin.anisotropy = 4;
  return { wl: wl / W, wr: (wr + 1) / W, wt: wt / H, rt: rt / H, skin, su: SKIN_W / (SKIN_W + SWATCH) };
}

/** a box body + gable roof behind the front, one geometry (one draw call), UVs into the shop's skin */
function shellGeometry(sh: Shell, Wf: number, Hf: number, depth: number) {
  const x0 = (sh.wl - 0.5) * Wf + 0.06;
  const x1 = (sh.wr - 0.5) * Wf - 0.06;
  const yTop = (1 - sh.wt) * Hf;
  const yRoof = yTop + Math.min(Math.max(0.6, (sh.wt - sh.rt) * Hf - 0.3), (x1 - x0) * 0.42);
  const z0 = -0.04;
  const z1 = -depth;
  const P: number[] = [];
  const U: number[] = [];
  const C: number[] = [];
  const I: number[] = [];
  const face = (p: number[][], uv: number[][], shade: number) => {
    const b = P.length / 3;
    p.forEach((q, k) => {
      P.push(...q);
      U.push(...uv[k]);
      C.push(shade, shade, shade * 0.98);
    });
    if (p.length === 4) I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    else I.push(b, b + 1, b + 2);
  };
  // UV bands in the skin (v up): the picture is the skin's left `su`, the roof swatch the rest
  const u = (x: number) => x * sh.su;
  const vLo = 0.08;
  const vHi = 1 - sh.wt;
  const sideL = [u(sh.wl + 0.02), u(sh.wl + 0.32)];
  const sideR = [u(sh.wr - 0.32), u(sh.wr - 0.02)];
  const mid = [u(0.3), u(0.7)];
  const ru = [sh.su + (1 - sh.su) * 0.15, sh.su + (1 - sh.su) * 0.85];
  face([[x0, 0, z1], [x0, 0, z0], [x0, yTop, z0], [x0, yTop, z1]], [[sideL[0], vLo], [sideL[1], vLo], [sideL[1], vHi], [sideL[0], vHi]], 0.84);
  face([[x1, 0, z0], [x1, 0, z1], [x1, yTop, z1], [x1, yTop, z0]], [[sideR[0], vLo], [sideR[1], vLo], [sideR[1], vHi], [sideR[0], vHi]], 0.74);
  face([[x1, 0, z1], [x0, 0, z1], [x0, yTop, z1], [x1, yTop, z1]], [[mid[1], vLo], [mid[0], vLo], [mid[0], vHi], [mid[1], vHi]], 0.66);
  // the gable roof: ridge along the depth, eaves over the walls
  const ov = 0.22;
  const xm = (x0 + x1) / 2;
  const ra = [x0 - ov, yTop - 0.05];
  const rb = [x1 + ov, yTop - 0.05];
  const rr = [xm, yRoof];
  const zb = z1 - ov;
  const zf = z0 + 0.02;
  face([[ra[0], ra[1], zb], [ra[0], ra[1], zf], [rr[0], rr[1], zf], [rr[0], rr[1], zb]], [[ru[0], 0.1], [ru[1], 0.1], [ru[1], 0.9], [ru[0], 0.9]], 0.96);
  face([[rb[0], rb[1], zf], [rb[0], rb[1], zb], [rr[0], rr[1], zb], [rr[0], rr[1], zf]], [[ru[0], 0.1], [ru[1], 0.1], [ru[1], 0.9], [ru[0], 0.9]], 0.78);
  face([[rb[0], rb[1], zb + 0.01], [ra[0], ra[1], zb + 0.01], [rr[0], rr[1], zb + 0.01]], [[ru[0], 0.2], [ru[1], 0.2], [(ru[0] + ru[1]) / 2, 0.8]], 0.66);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.setIndex(I);
  geo.computeBoundingSphere();
  // the ink edges: the body's back corners and the roof's outline
  const E: number[] = [];
  const seg = (p: number[], q: number[]) => E.push(...p, ...q);
  for (const x of [x0, x1]) {
    seg([x, 0, z1], [x, yTop, z1]);
    seg([x, yTop, z1], [x, yTop, z0]);
  }
  seg([x0, 0, z1], [x1, 0, z1]);
  seg([ra[0], ra[1], zb], [rr[0], rr[1], zb]);
  seg([rb[0], rb[1], zb], [rr[0], rr[1], zb]);
  seg([rr[0], rr[1], zb], [rr[0], rr[1], zf]);
  seg([ra[0], ra[1], zb], [ra[0], ra[1], zf]);
  seg([rb[0], rb[1], zb], [rb[0], rb[1], zf]);
  const edges = new THREE.BufferGeometry();
  edges.setAttribute('position', new THREE.Float32BufferAttribute(E, 3));
  return { geo, edges, skin: sh.skin };
}

/**
 * The shops: a pool of MAX_SHOPS_SHOWN slots. Each frame the nearest shops of the endless town (townWorld.ts) within CULL_D
 * take a slot (one that is already theirs keeps it; a free slot is re-dressed with that shop's painted front, shell and
 * ink edges), so the count drawn never grows however far you walk.
 */
function Shops({ maps, lay, world, refs }: { maps: THREE.Texture[]; lay: TownLayout; world: RefObject<World>; refs: RefObject<(THREE.Group | null)[]> }) {
  // the 3D modeller's shop buildings (apps/web/public/models3d/uranus/manifest.json): normalised to height 1, centred on the
  // ground, painted texture; they join the painted fronts as more kinds of shop (their front is taken as +z)
  const gl3 = useGLTF(MODEL_SHOPS.map((m) => `/models3d/uranus/${m.file}`)) as unknown as { scene: THREE.Object3D }[];
  const protos = useMemo(
    () =>
      gl3.map((g) => {
        const p = g.scene.clone(true);
        p.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const old = mesh.material as THREE.MeshStandardMaterial;
          if (old.map) old.map.colorSpace = THREE.SRGBColorSpace;
          mesh.material = bend(new THREE.MeshBasicMaterial({ map: old.map ?? null, color: new THREE.Color(1.06, 1.03, 1.0) }));
          mesh.frustumCulled = false;
        });
        const box = new THREE.Box3().setFromObject(p);
        const c = box.getCenter(new THREE.Vector3());
        p.position.set(-c.x, -box.min.y, -c.z);
        const size = box.getSize(new THREE.Vector3());
        return { p, w: size.x * SHOP_H, depth: size.z * SHOP_H };
      }),
    [gl3],
  );
  useMemo(
    () =>
      configureFronts([
        ...lay.shops.map((L) => ({ w: SHOP_H * L.aspect, door: L.door })),
        ...protos.map((m) => ({ w: m.w, depth: m.depth, door: [0.5, 0.8, 0.2, 0.3] as [number, number, number, number] })),
      ]),
    [lay.shops, protos],
  );
  const shells = useMemo(
    () =>
      lay.shops.map((L, i) => {
        const img = maps[i].image as CanvasImageSource & { width: number; height: number };
        const Wf = SHOP_H * L.aspect;
        return shellGeometry(measureFront(img), Wf, SHOP_H, Wf * 0.62);
      }),
    [lay.shops, maps],
  );
  const mats = useMemo(
    () => ({
      front: maps.map((m) => bend(new THREE.MeshBasicMaterial({ map: m, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }))),
      shell: shells.map((sh) => bend(new THREE.MeshBasicMaterial({ map: sh.skin, vertexColors: true, side: THREE.DoubleSide }))),
      ink: bend(new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.55 })),
    }),
    [maps, shells],
  );
  const front = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  useEffect(
    () => () => {
      shells.forEach((s) => (s.geo.dispose(), s.edges.dispose(), s.skin.dispose()));
      mats.front.forEach((m) => m.dispose());
      mats.shell.forEach((m) => m.dispose());
      mats.ink.dispose();
      front.dispose();
    },
    [shells, mats, front],
  );
  const slotKey = useRef<number[]>(Array.from({ length: MAX_SHOPS_SHOWN }, () => -1));
  useFrame(() => {
    const { x, z } = world.current;
    const want = shopsNear(x, z, CULL_D).slice(0, MAX_SHOPS_SHOWN);
    const keys = slotKey.current;
    const taken = new Set<number>();
    for (let i = 0; i < keys.length; i++) if (want.some((s) => s.key === keys[i])) taken.add(keys[i]);
    for (let i = 0; i < keys.length; i++) {
      if (taken.has(keys[i])) continue;
      const nx = want.find((s) => !taken.has(s.key) && !keys.includes(s.key));
      keys[i] = nx ? nx.key : -1;
      if (nx) {
        taken.add(nx.key);
        const g = refs.current[i];
        if (!g) continue;
        const np = lay.shops.length;
        const isModel = nx.fi >= np;
        const L = lay.shops[nx.fi];
        const sink = isModel ? 0 : -(1 - (L.sill ?? 1)) * SHOP_H;
        g.position.set(nx.x, sink, nx.z);
        g.rotation.y = nx.yaw;
        g.userData = { key: nx.key, w: nx.w, depth: isModel ? protos[nx.fi - np].depth : nx.w * 0.62, sink, fi: nx.fi };
        const [f, sh, ink, ...ms] = g.children as THREE.Mesh[];
        f.visible = sh.visible = ink.visible = !isModel;
        ms.forEach((m, k) => (m.visible = isModel && k === nx.fi - np));
        if (!isModel) {
          f.material = mats.front[nx.fi];
          f.scale.set(nx.w, SHOP_H, 1);
          sh.geometry = shells[nx.fi].geo;
          sh.material = mats.shell[nx.fi];
          (ink as unknown as THREE.LineSegments).geometry = shells[nx.fi].edges;
        }
      }
    }
    for (let i = 0; i < keys.length; i++) {
      const g = refs.current[i];
      if (g) g.visible = keys[i] >= 0;
    }
    world.current.shown = want.length;
  });
  return (
    <>
      {slotKey.current.map((_, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} visible={false} userData={{ key: -1, w: 7, sink: 0, fi: 0 }}>
          <mesh geometry={front} material={mats.front[0]} position={[0, SHOP_H / 2, 0]} scale={[7, SHOP_H, 1]} frustumCulled={false} />
          <mesh geometry={shells[0].geo} material={mats.shell[0]} frustumCulled={false} />
          <lineSegments geometry={shells[0].edges} material={mats.ink} frustumCulled={false} />
          {protos.map((m, k) => (
            <group key={k} visible={false} scale={SHOP_H}>
              <primitive object={m.p.clone(true)} />
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

/** each drawn shop's keeper: the maker's painted mini beside the door; waves when you come near (pooled with the shop slots) */
function Keepers({ maps, lay, world, shops }: { maps: THREE.Texture[]; lay: TownLayout; world: RefObject<World>; shops: RefObject<(THREE.Group | null)[]> }) {
  const unit = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const mats = useMemo(() => maps.map((m) => bend(new THREE.MeshBasicMaterial({ map: m, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }))), [maps]);
  useEffect(
    () => () => {
      unit.dispose();
      mats.forEach((m) => m.dispose());
    },
    [unit, mats],
  );
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFaceCamera(refs);
  useFrame(() => {
    const { t, x, z } = world.current;
    for (let i = 0; i < MAX_SHOPS_SHOWN; i++) {
      const g = refs.current[i];
      const sg = shops.current[i];
      if (!g || !sg) continue;
      const { key, w } = sg.userData as { key: number; w: number };
      const s = sg.visible ? shopByKey(key) : null;
      if (!s) {
        g.visible = false;
        continue;
      }
      const sn = Math.sin(s.yaw);
      const cs = Math.cos(s.yaw);
      const kx = s.x + cs * (w / 2 + 0.9) + sn * 1.5;
      const kz = s.z - sn * (w / 2 + 0.9) + cs * 1.5;
      const d = Math.hypot(kx - x, kz - z);
      g.visible = d < CULL_D - 6;
      g.position.set(kx, 0.04 * Math.abs(Math.sin(t * 2 + i)), kz);
      const mi = identityOf(key, 97) % lay.minis.length;
      const mesh = g.children[0] as THREE.Mesh;
      if (mesh.material !== mats[mi]) {
        mesh.material = mats[mi];
        mesh.scale.set(lay.minis[mi].aspect, 1, 1);
      }
      const near = d < 4.2;
      g.rotation.z = (near ? 0.16 : 0.03) * Math.sin(t * (near ? 7 : 3) + i);
    }
  });
  return (
    <>
      {Array.from({ length: MAX_SHOPS_SHOWN }, (_, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} visible={false}>
          <mesh geometry={unit} material={mats[0]} position={[0, 0.5, 0]} scale={[lay.minis[0].aspect, 1, 1]} frustumCulled={false} />
        </group>
      ))}
    </>
  );
}

/**
 * You, in 3D: the KIMORIN-style hood member (a Hunyuan model of our painted hood figure, simplified to ~11k triangles),
 * painted texture, unlit with three soft painted light steps, the robe recoloured to your colour, an ink outline, and a
 * procedural walk (legs swing under the robe, arms swing, the body bobs and leans). Seen from behind and the side.
 */
const WALK_GLSL = /* glsl */ `
uniform float uPhase;
uniform float uAmp;
uniform float uOutline;
varying float vShade;
vec3 walkBend(vec3 p) {
  // model space: y -0.563..0.563, x +-0.344, front +z
  float leg = clamp((-0.12 - p.y) / 0.44, 0.0, 1.0);
  float side = p.x >= 0.0 ? 1.0 : -1.0;
  float sw = sin(uPhase);
  p.z += side * sw * 0.12 * leg * uAmp;
  p.y += max(0.0, side * sw) * 0.03 * leg * uAmp;
  float arm = clamp((abs(p.x) - 0.19) / 0.15, 0.0, 1.0) * step(-0.05, p.y) * step(p.y, 0.32);
  p.z -= side * sw * 0.08 * arm * uAmp;
  return p;
}
`;
const HSV_GLSL = /* glsl */ `
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-10)),d/(q.x+1e-10),q.x);}
vec3 hsv2rgb(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}
`;
type WalkU = { uPhase: { value: number }; uAmp: { value: number } };
function walkerMaterial(map: THREE.Texture | null, robe: Robe, outline: boolean): { m: THREE.MeshBasicMaterial; u: WalkU } {
  const m = new THREE.MeshBasicMaterial(outline ? { color: INK, side: THREE.BackSide } : { map });
  const u = { uPhase: { value: 0 }, uAmp: { value: 0 } };
  const extra = { uOutline: { value: outline ? 0.012 : 0 }, uRobe: { value: new THREE.Vector3(robe?.hue ?? 0, robe?.sat ?? 1, robe?.val ?? 1) }, uRobeOn: { value: robe && !outline ? 1 : 0 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u, extra, { uBendC: BEND.center, uBendR: BEND.radius });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${BEND_GLSL}\n${WALK_GLSL}\nvoid main() {`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = walkBend(vec3(position)) + normalize(normal) * uOutline;
vec3 wn = normalize(mat3(modelMatrix) * normal);
float lit = clamp(dot(wn, normalize(vec3(-0.45, 0.85, 0.35))), 0.0, 1.0);
vShade = lit > 0.55 ? 1.0 : (lit > 0.18 ? 0.86 : 0.72);`,
      )
      .replace('#include <project_vertex>', 'vec4 bwp = bendWorld(modelMatrix * vec4(transformed, 1.0));\nvec4 mvPosition = viewMatrix * bwp;\ngl_Position = projectionMatrix * mvPosition;');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform vec3 uRobe;\nuniform float uRobeOn;\nvarying float vShade;\n${HSV_GLSL}\nvoid main() {`);
    if (!outline)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
if (uRobeOn > 0.5) {
  vec3 h = rgb2hsv(diffuseColor.rgb);
  float red = 1.0 - smoothstep(0.03, 0.09, min(h.x, 1.0 - h.x));
  float robe = red * smoothstep(0.35, 0.55, h.y) * smoothstep(0.06, 0.18, h.z);
  vec3 nc = hsv2rgb(vec3(uRobe.x, clamp(h.y * uRobe.y, 0.0, 1.0), clamp(h.z * uRobe.z, 0.0, 1.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, nc, robe);
}
diffuseColor.rgb *= vShade;`,
      );
  };
  m.customProgramCacheKey = () => (outline ? 'walker-ink' : 'walker');
  return { m, u };
}

function Walker3D({ world, robe }: { world: RefObject<World>; robe: Robe }) {
  const { scene: src } = useGLTF('/lab/uranus-town/walker.glb');
  const H = 1.55;
  const scale = H / 1.126;
  const { body, mat, ink } = useMemo(() => {
    const mesh = src.getObjectByProperty('isMesh', true) as THREE.Mesh;
    const old = mesh.material as THREE.MeshStandardMaterial;
    const map = old.map ?? null;
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    // the model's node turns it upright (+90° about x): bake that in, so the walk works in y-up model space
    mesh.updateMatrix();
    const body = (mesh.geometry as THREE.BufferGeometry).clone().applyMatrix4(mesh.matrix);
    body.computeBoundingBox();
    return { body, mat: walkerMaterial(map, robe, false), ink: walkerMaterial(null, null, true) };
  }, [src, robe]);
  const shadow = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const grd = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    grd.addColorStop(0, 'rgba(70,40,80,0.42)');
    grd.addColorStop(1, 'rgba(70,40,80,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }, []);
  useEffect(() => () => (body.dispose(), mat.m.dispose(), ink.m.dispose(), shadow.dispose()), [body, mat, ink, shadow]);
  const g = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const sh = useRef<THREE.Mesh>(null);
  const yawS = useRef(0);
  useFrame(() => {
    const { x, z, bob, yaw, speed, dt } = world.current;
    // turn smoothly toward the heading, the shortest way round
    const d = Math.atan2(Math.sin(yaw - yawS.current), Math.cos(yaw - yawS.current));
    yawS.current += d * (1 - Math.exp(-dt * 9));
    const amp = Math.min(1, speed / 1.6);
    const ph = bob * Math.PI * 2;
    for (const u of [mat.u, ink.u]) {
      u.uPhase.value = ph;
      u.uAmp.value = amp;
    }
    // heading a (the STREETS angle, direction (sin a, −cos a)) → the model's +z front turned that way
    g.current?.position.set(x, 0, z);
    if (g.current) g.current.rotation.y = Math.PI - yawS.current;
    if (inner.current) {
      inner.current.position.y = 0.563 * scale + Math.abs(Math.sin(ph)) * 0.05 * amp;
      inner.current.rotation.x = 0.08 * amp;
      inner.current.rotation.z = Math.sin(ph) * 0.03 * amp;
    }
    sh.current?.position.set(x, 0.01, z);
  });
  return (
    <>
      <group ref={g}>
        <group ref={inner} scale={scale}>
          <mesh geometry={body} material={mat.m} frustumCulled={false} renderOrder={40} />
          <mesh geometry={body} material={ink.m} frustumCulled={false} renderOrder={39} />
        </group>
      </group>
      <mesh ref={sh} rotation-x={-Math.PI / 2} frustumCulled={false}>
        <planeGeometry args={[1.1, 0.7]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} onBeforeCompile={bendCompile} />
      </mesh>
    </>
  );
}

/** the fountains of the plazas near you (a pool of four, dressed from the endless town); the home one is bigger, a landmark */
function Fountains({ map, lay, world, h }: { map: THREE.Texture; lay: TownLayout; world: RefObject<World>; h: number }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFaceCamera(refs);
  useFrame(() => {
    const { x, z } = world.current;
    const near = fountainsNear(x, z, CULL_D + 2);
    refs.current.forEach((g, i) => {
      if (!g) return;
      const f = near[i];
      g.visible = !!f;
      if (!f) return;
      const home = f[0] === 0 && f[1] === 0;
      const k = home ? 1.35 : 1;
      g.scale.setScalar(k);
      g.position.set(f[0], -(1 - (lay.fountain.sill ?? 1)) * h * k, f[1]);
    });
  });
  return (
    <>
      {Array.from({ length: 4 }, (_, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} visible={false}>
          <Card map={map} aspect={lay.fountain.aspect} h={h} />
        </group>
      ))}
    </>
  );
}

/** lamps, planters and bunting of the cells near you: three instanced meshes, rebuilt as you cross into a new cell */
function Decorations({ lamp, planter, bunting, lay, world }: { lamp: THREE.Texture; planter: THREE.Texture; bunting: THREE.Texture; lay: TownLayout; world: RefObject<World> }) {
  const LAMP_H = 3.2;
  const PL_H = 0.9;
  const BW = 6.6;
  const refs = { lamp: useRef<THREE.InstancedMesh>(null), planter: useRef<THREE.InstancedMesh>(null), bunting: useRef<THREE.InstancedMesh>(null) };
  const LIM = { lamp: 150, planter: 120, bunting: 30 };
  const list = useRef<Decor[]>([]);
  const at = useRef<[number, number]>([1e9, 1e9]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ camera }) => {
    const { x, z } = world.current;
    // the list is rebuilt when the walker has moved 5 units from the last build
    if (Math.hypot(x - at.current[0], z - at.current[1]) > 5) {
      at.current = [x, z];
      list.current = decorNear(x, z, CULL_D + 6).filter((d) => Math.hypot(d.x - x, d.z - z) < CULL_D + 6);
    }
    const n = { lamp: 0, planter: 0, bunting: 0 };
    for (const d of list.current) {
      const m = refs[d.kind].current;
      if (!m || n[d.kind] >= LIM[d.kind]) continue;
      if (d.kind === 'bunting') {
        // the bunting near you shrinks away (it would hang across your own back)
        const e = Math.min(1, Math.max(0, (Math.hypot(d.x - x, d.z - z) - 6) / 4));
        o.position.set(d.x, 4.3, d.z);
        o.rotation.set(0, d.yaw, 0);
        o.scale.setScalar(Math.max(0.001, e * e * (3 - 2 * e)));
      } else {
        o.position.set(d.x, d.kind === 'lamp' ? LAMP_H / 2 : PL_H / 2, d.z);
        o.rotation.set(0, Math.atan2(camera.position.x - d.x, camera.position.z - d.z), 0);
        // standing near the camera it would fill the screen: it shrinks away (as the shoppers fade)
        const e = Math.min(1, Math.max(0, (Math.hypot(d.x - camera.position.x, d.z - camera.position.z) - 2.6) / 2.4));
        o.scale.setScalar(Math.max(0.001, e * e * (3 - 2 * e)));
      }
      o.updateMatrix();
      m.setMatrixAt(n[d.kind]++, o.matrix);
    }
    for (const k of ['lamp', 'planter', 'bunting'] as const) {
      const m = refs[k].current;
      if (!m) continue;
      m.count = n[k];
      m.instanceMatrix.needsUpdate = true;
    }
  });
  const mat = (map: THREE.Texture, a: number) => <meshBasicMaterial map={map} transparent alphaTest={a} side={THREE.DoubleSide} onBeforeCompile={bendCompile} />;
  return (
    <>
      <instancedMesh ref={refs.lamp} args={[undefined, undefined, LIM.lamp]} frustumCulled={false}>
        <planeGeometry args={[LAMP_H * lay.lamp.aspect, LAMP_H]} />
        {mat(lamp, 0.35)}
      </instancedMesh>
      <instancedMesh ref={refs.planter} args={[undefined, undefined, LIM.planter]} frustumCulled={false}>
        <planeGeometry args={[PL_H * lay.planter.aspect, PL_H]} />
        {mat(planter, 0.35)}
      </instancedMesh>
      <instancedMesh ref={refs.bunting} args={[undefined, undefined, LIM.bunting]} frustumCulled={false}>
        <planeGeometry args={[BW, BW / lay.bunting.aspect]} />
        {mat(bunting, 0.3)}
      </instancedMesh>
    </>
  );
}

function Town({ lay, base, quality, robe, world, onReady }: { lay: TownLayout; base: string; quality: Quality; robe: Robe; world: RefObject<World>; onReady: (sc: TownScene) => void }) {
  const hi = quality === 'hi';
  const { gl, camera, size, advance, raycaster } = useThree();
  const aniso = Math.min(hi ? 8 : 4, gl.capabilities.getMaxAnisotropy());
  const prep = (t: THREE.Texture | THREE.Texture[]) => void (Array.isArray(t) ? t : [t]).forEach((x) => srgb(x, aniso));
  const [sky, floor, fountain, lamp, planter, bunting] = useTexture([lay.sky, lay.floor, lay.fountain.src, lay.lamp.src, lay.planter.src, lay.bunting.src].map((s) => url(base, s)), prep);
  const shopMaps = useTexture(lay.shops.map((s) => url(base, s.src)), prep);
  const miniMaps = useTexture(lay.minis.map((s) => url(base, s.src)), prep);
  const cloudMaps = useTexture(lay.clouds.map((s) => url(base, s.src)), prep);
  // leaving the town frees its pictures and models (R3F disposes the renderer and the scene itself on unmount; drei's
  // loaders keep a cache, which is emptied here so nothing of the town stays in memory at home or in chat)
  useEffect(
    () => () => {
      const all = [lay.sky, lay.floor, lay.fountain.src, lay.lamp.src, lay.planter.src, lay.bunting.src, ...lay.shops.map((s) => s.src), ...lay.minis.map((s) => s.src), ...lay.clouds.map((s) => s.src)].map((s) => url(base, s));
      for (const t of [sky, floor, fountain, lamp, planter, bunting, ...shopMaps, ...miniMaps, ...cloudMaps]) t.dispose();
      useTexture.clear(all);
      useGLTF.clear('/lab/uranus3d/smallballoon.glb');
      useGLTF.clear(MODEL_SHOPS.map((m) => `/models3d/uranus/${m.file}`));
      useGLTF.clear('/lab/uranus-town/walker.glb');
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const shopRefs = useRef<(THREE.Group | null)[]>([]);

  // a phone held upright needs a wider view
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = size.width / size.height < 0.8 ? 66 : size.width / size.height > 1.2 ? 42 : 50;
    cam.updateProjectionMatrix();
  }, [camera, size.width, size.height]);

  // the camera follows from behind and above, and slowly turns to look the way you walk (not when you walk toward it)
  const camYaw = useRef(0);
  const camPos = useRef(new THREE.Vector3(0, CAM_UP, CAM_BACK + 5.2));
  const camLook = useRef(new THREE.Vector3(0, 1.35, 0.6));
  const boom = useRef(CAM_BACK);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  /** is (px, pz) inside a drawn shop's body (with a little room)? the camera's boom shortens so it never sits in a wall */
  const inShop = (px: number, pz: number) => {
    for (const g of shopRefs.current) {
      if (!g?.visible) continue;
      const dx = px - g.position.x;
      const dz = pz - g.position.z;
      if (dx * dx + dz * dz > 100) continue;
      const c = Math.cos(g.rotation.y);
      const s = Math.sin(g.rotation.y);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const { w, depth } = g.userData as { w: number; depth: number };
      if (Math.abs(lx) < w / 2 + 0.6 && lz < 0.9 && lz > -depth - 0.8) return true;
    }
    return false;
  };
  useFrame(() => {
    const { dt, x, z, bob, yaw, speed } = world.current;
    BEND.center.value.set(x, 0, z);
    BEND.radius.value = planet.R;
    if (world.current.auto != null) {
      // a walk to a door (a tap): the view swings round to look the way you go, and at the door to face the shop
      const a = world.current.auto;
      camYaw.current += Math.atan2(Math.sin(a - camYaw.current), Math.cos(a - camYaw.current)) * (1 - Math.exp(-dt * 3.2));
    } else if (speed > 0.35) {
      // by hand, walking toward the camera keeps the view (the finger means the same thing on screen)
      const d = Math.atan2(Math.sin(yaw - camYaw.current), Math.cos(yaw - camYaw.current));
      if (Math.abs(d) < 1.75) camYaw.current += d * (1 - Math.exp(-dt * 0.9 * Math.min(1, speed / 1.5)));
    }
    const [fx, fz] = along(camYaw.current);
    const k = dt > 0 ? 1 - Math.exp(-dt * 3.2) : 1;
    // landscape: a little further back and higher, so the shops at the sides do not crowd the walker
    const wide = size.width / size.height > 1.2 ? 1.22 : 1;
    let L = CAM_BACK * wide;
    while (L > 2.6 && inShop(x - fx * L, z - fz * L)) L -= 0.35;
    boom.current += (L - boom.current) * (L < boom.current ? Math.min(1, k * 3) : k);
    const B = boom.current;
    tmp.set(x - fx * B, CAM_UP * wide * (0.75 + 0.25 * (B / (CAM_BACK * wide))) + 0.03 * Math.abs(Math.sin(bob * Math.PI)), z - fz * B);
    // a jump (back to the plaza) is cut, not flown
    if (camPos.current.distanceTo(tmp) > 9) camPos.current.copy(tmp);
    else camPos.current.lerp(tmp, k);
    const upright = size.width / size.height < 0.8;
    camLook.current.lerp(tmp.set(x + fx * 4.6, upright ? 1.6 : 1.1, z + fz * 4.6), k);
    camera.position.copy(camPos.current);
    camera.lookAt(camLook.current);
    camera.updateMatrixWorld();
  }, -1);

  // what TownLab's loop needs from the scene
  const sizeRef = useRef(size);
  sizeRef.current = size;
  useEffect(() => {
    const ndc = new THREE.Vector2();
    const v = new THREE.Vector3();
    const sphere = new THREE.Sphere(new THREE.Vector3(), planet.R);
    const hit = new THREE.Vector3();
    const aim = (sx: number, sy: number) => raycaster.setFromCamera(ndc.set((sx / sizeRef.current.width) * 2 - 1, -(sy / sizeRef.current.height) * 2 + 1), camera);
    const screen = (x: number, y: number, z: number): [number, number] => {
      const w = world.current;
      const [bx, by, bz] = bendPoint(w.x, w.z, x, y, z);
      v.set(bx, by, bz).project(camera);
      return [((v.x + 1) / 2) * sizeRef.current.width, ((1 - v.y) / 2) * sizeRef.current.height];
    };
    onReady({
      resize: () => {},
      draw: (t, x, z, bob, yaw, speed, auto = null) => {
        const w = world.current;
        if (w.hold) return;
        w.dt = Math.max(0, Math.min(0.1, t - w.t));
        Object.assign(w, { t, x, z, bob, yaw, speed, auto });
        advance(t * 1000);
      },
      camYaw: () => camYaw.current,
      hold: (on) => void (world.current.hold = on),
      ground: (sx, sy) => {
        aim(sx, sy);
        const w = world.current;
        sphere.center.set(w.x, -planet.R, w.z);
        if (!raycaster.ray.intersectSphere(sphere, hit)) return null;
        return unbendGround(w.x, w.z, hit.x, hit.y, hit.z);
      },
      screen,
      pickShop: (sx, sy) => {
        const w = world.current;
        let best: number | null = null;
        let bestD = Infinity;
        for (let i = 0; i < MAX_SHOPS_SHOWN; i++) {
          const g = shopRefs.current[i];
          if (!g?.visible) continue;
          const { w: Wf, sink, key } = g.userData as { w: number; sink: number; key: number };
          let x0 = Infinity;
          let x1 = -Infinity;
          let y0 = Infinity;
          let y1 = -Infinity;
          const c = Math.cos(g.rotation.y);
          const s = Math.sin(g.rotation.y);
          for (const lx of [-Wf / 2, Wf / 2])
            for (const ly of [sink + SHOP_H * 0.08, sink + SHOP_H]) {
              const [px, py] = screen(g.position.x + lx * c, ly, g.position.z - lx * s);
              x0 = Math.min(x0, px);
              x1 = Math.max(x1, px);
              y0 = Math.min(y0, py);
              y1 = Math.max(y1, py);
            }
          if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) {
            const d = Math.hypot(g.position.x - w.x, g.position.z - w.z);
            if (d < bestD) {
              bestD = d;
              best = key;
            }
          }
        }
        return best;
      },
      door: (key) => doorOf(key),
      nearDoor: (range) => nearDoor(world.current.x, world.current.z, range),
      info: () => `${world.current.shown} shops drawn · planet r${planet.R} · ${quality} · ${sizeRef.current.width}×${sizeRef.current.height} · px ${gl.getPixelRatio().toFixed(2)} · ${gl.info.render.calls} calls · ${Math.round(gl.info.render.triangles / 1000)}k tris`,
      dispose: () => {},
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const FOUNT_H = 4.6;
  return (
    <>
      <color attach="background" args={[lay.haze]} />
      <fog attach="fog" args={[lay.haze, 24, 62]} />
      <Sky map={sky} />
      <Ground floor={floor} hi={hi} world={world} />
      <Fountains map={fountain} lay={lay} world={world} h={FOUNT_H} />
      <Shops maps={shopMaps} lay={lay} world={world} refs={shopRefs} />
      <Decorations lamp={lamp} planter={planter} bunting={bunting} lay={lay} world={world} />
      <Clouds maps={cloudMaps} lay={lay} hi={hi} world={world} />
      <Suspense fallback={null}>
        <Balloons hi={hi} world={world} />
      </Suspense>
      <Strollers maps={miniMaps} lay={lay} hi={hi} world={world} />
      <Keepers maps={miniMaps} lay={lay} world={world} shops={shopRefs} />
      <Suspense fallback={null}>
        <Walker3D world={world} robe={robe} />
      </Suspense>
    </>
  );
}

/**
 * The resolution follows the real frame time: looked at every 1.5 s, a step down when frames take over 24 ms, a step up
 * under 14 ms. (drei's PerformanceMonitor was tried first: it took over 8 s to come down two steps on a slow machine.)
 */
function Adapt({ min, max, set }: { min: number; max: number; set: (f: (d: number) => number) => void }) {
  const s = useRef({ last: 0, at: 0, ft: 16 });
  useFrame(() => {
    const now = performance.now();
    const a = s.current;
    const d = now - a.last;
    a.last = now;
    if (d > 0 && d < 500) a.ft += (d - a.ft) * 0.05;
    if (!a.at) a.at = now;
    if (now - a.at < 1500) return;
    a.at = now;
    if (a.ft > 24) set((p) => Math.max(min, p - 0.25));
    else if (a.ft < 14) set((p) => Math.min(max, p + 0.25));
  });
  return null;
}

/**
 * The town's canvas. `onReady` hands TownLab the scene's handle once every picture is loaded. The resolution steps down
 * by itself on a slow phone and back up on a fast one; `adapt=false` for the recorder.
 */
export const TownCanvas = memo(function TownCanvas({ lay, base, quality, robe, adapt, onReady }: { lay: TownLayout; base: string; quality: Quality; robe: Robe; adapt: boolean; onReady: (sc: TownScene) => void }) {
  const hi = quality === 'hi';
  const world = useRef<World>({ t: 0, dt: 0, x: HOME[0], z: HOME[1], bob: 0, yaw: 0, speed: 0, hold: false, shown: 0, auto: null });
  const prMax = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, hi ? 2 : 1.25);
  const prMin = hi ? 1 : 0.7;
  const [dpr, setDpr] = useState(Math.min(prMax, hi ? 1.75 : 1));
  return (
    <Canvas flat frameloop="never" dpr={dpr} gl={{ antialias: hi, alpha: false, powerPreference: 'high-performance' }} camera={{ fov: 50, near: 0.1, far: 260 }} style={{ position: 'absolute', inset: 0, touchAction: 'none' }}>
      {adapt ? <Adapt min={prMin} max={prMax} set={setDpr} /> : null}
      <Suspense fallback={null}>
        <Town lay={lay} base={base} quality={quality} robe={robe} world={world} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
});
