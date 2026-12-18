'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { BEND, PAL, bend, bendY, blobTex, bushGeo, cloudGeo, cloudTex, crownGeo, crownGeoLo, jupiterTex, leafy, toon, trunkGeo } from '@/components/meadow/look';
import { CROWNS } from '@/components/meadow/MeadowCanvas';
import { createBrushFx } from '@/components/meadow/extras';
import { CATEGORY_BY_ID } from '@/lib/trip3d/categoryTrees';
import { rng } from '@/lib/meadow/world';
import { HOME_ISLAND, ISLANDS } from '@/lib/sky/islands';
import { stepSky, type SkyInput, type SkyState } from '@/lib/sky/sky';
import type { RingTree } from '@/lib/sky/ring';
import { ATLAS_COLS, ATLAS_ROWS, bankTex, bigCloudTex, butterflyTex, floatIslandGeo, makeCardAtlas, seaTex } from './skyLook';

/**
 * The sky (sky exploration phase 1; design/spec/sky-explore.md): the player flies high over a painted cloud sea and looks down at the
 * floating islands, each with one big tree holding an uchiwa with its category word. Plain three.js, one WebGL context (the meadow is
 * closed while the sky is open), no post pass. Same camera rule as the meadow: it never turns (north is up), it follows from
 * behind-above, the figure in the thumb zone; fixed altitude, fixed pitch (no motion sickness).
 * Draws: sky 3, sea 2, mid clouds 1, islands 1, trunks 1, crowns 2, under-puffs 1, cards 1, shadows 1, dabs 1, hero ~10.
 */
export type SkyView = {
  /** screen point -> the island (or 'home') there */
  pick: (x: number, y: number) => string | null;
  anchor: () => { x: number; y: number };
  /** where an island's card is on the screen (CSS px), and whether it is in front of the camera */
  project: (id: string) => { x: number; y: number; front: boolean };
  stats: () => { calls: number; tris: number; fps: number; dpr: number };
};

/** heights: cloud sea 0, island tops, the flier */
export const ISLAND_TOP = 22;
export const FLY_Y = 120;
const QV = (k: string, d: number) => Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : '') || d;
const PITCH = THREE.MathUtils.degToRad(QV('skypitch', 50));
const DIST = QV('skydist', 62);
const FOV = 40;
const AHEAD = 16;
/** the camera looks at a point this far below the flier (so the figure sits low on the screen, in the thumb zone) */
const DROP = 16;
/** see SkyState.look: how far north of the flier the island plane shows under it on the screen (at cruise) */
export function skyLook(y = ISLAND_TOP) {
  const fy = FLY_Y - DROP, camY = fy + Math.sin(PITCH) * DIST, camZ = -AHEAD + Math.cos(PITCH) * DIST;
  const t = (camY - y) / (camY - FLY_Y);
  return camZ * (t - 1);
}
const HERO_H = 4.6;
const BIG_H = 21;
const SMALL_H = 6.5;
const QP = (k: string, d: number) => Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : '') || d;

type Place = { id: string; x: number; z: number; r: number; crown: string; subs: string[]; fan: number; tag: number; tint: string; shape: [number, number] };
/** each island its own look at a glance: a grass / clay tint and a stretch of its outline (one geometry, per-instance colour and scale) */
const LOOKS: Record<string, { tint: string; shape: [number, number] }> = {
  ramen: { tint: '#fff0cc', shape: [1.12, 0.9] },
  kpop: { tint: '#ffe2ef', shape: [0.92, 1.1] },
  game: { tint: '#dcfff0', shape: [1.18, 0.86] },
  cat: { tint: '#fff6dc', shape: [1.0, 1.0] },
  home: { tint: '#ffffff', shape: [1.0, 1.0] },
};
/** prefers-reduced-motion: a short lift, no island bob, calmer fliers */
const CALM = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function SkyCanvas({ st, inp, member, intro, ring, onView, onLanded }: { st: SkyState; inp: React.MutableRefObject<SkyInput>; member: string; intro: boolean; ring: RingTree[]; onView: (v: SkyView) => void; onLanded: (to: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const landed = useRef(onLanded);
  landed.current = onLanded;
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // pixel ratio: ?dpr= fixes it; else start at the device's (max 2) and step down while the frame rate is low, back up when there is room
    // (like the meadow: down after ~2 s under 45 fps, up after ~6 s over 57)
    const DPR_Q = QP('dpr', 0);
    const DPRS = DPR_Q ? [DPR_Q] : [Math.min(2, window.devicePixelRatio || 1), 1.5, 1.25, 1, 0.85].filter((v, i, a) => v <= a[0] && a.indexOf(v) === i);
    let dprI = 0, slow = 0, fast = 0;
    renderer.setPixelRatio(DPRS[0]);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    // fades in once the flier is there (no empty sky flash on a cold start; the lift-off clouds cover it otherwise)
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;opacity:0;transition:opacity .5s';
    const show = () => (renderer.domElement.style.opacity = '1');
    const showT = window.setTimeout(show, 4000);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PAL.skyMid);
    scene.fog = new THREE.Fog(new THREE.Color('#e6dcee'), 260, 760);
    const cam = new THREE.PerspectiveCamera(FOV, 1, 1, 2200);
    const disposables: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
    let gone = false;
    BEND.uBend.value = QP('skybend', 0.0009);

    scene.add(new THREE.HemisphereLight(new THREE.Color('#e6dcff'), new THREE.Color('#c8c4ec'), 1.25));
    const sun = new THREE.DirectionalLight(new THREE.Color('#fff2cc'), 2.0);
    sun.position.set(-0.75, 1, 0.55);
    scene.add(sun);

    // sky dome (blue top, lavender middle, peach horizon), Jupiter, a band of painted clouds on the horizon (all follow the camera)
    const sky = new THREE.Mesh(
      keep(new THREE.SphereGeometry(1500, 24, 12)),
      keep(new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { a: { value: new THREE.Color(PAL.skyTop) }, b: { value: new THREE.Color(PAL.skyMid) }, c: { value: new THREE.Color(PAL.skyLow) } },
        vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 a; uniform vec3 b; uniform vec3 c; varying vec3 vp; void main(){ float h = vp.y + 0.08; vec3 col = mix(c, b, smoothstep(0.0, 0.16, h)); col = mix(col, a, smoothstep(0.2, 0.42, h)); gl_FragColor = vec4(col, 1.0);\n#include <colorspace_fragment>\n}',
      })),
    );
    sky.renderOrder = -10;
    scene.add(sky);
    const jup = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: keep(jupiterTex()), transparent: true, fog: false, depthWrite: false })));
    jup.scale.setScalar(150);
    jup.renderOrder = -7;
    scene.add(jup);
    const band = new THREE.Group();
    {
      const r = rng(23);
      const bi = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.625)), keep(new THREE.MeshBasicMaterial({ map: keep(cloudTex()), transparent: true, depthWrite: false, fog: false })), 36);
      const o = new THREE.Object3D();
      for (let i = 0; i < 36; i++) {
        const az = -0.7 + (i / 35) * 1.4 + (r() - 0.5) * 0.05;
        const el = THREE.MathUtils.degToRad(-1.5 + r() * 3.5);
        o.position.set(Math.sin(az) * Math.cos(el) * 1100, Math.sin(el) * 1100, -Math.cos(az) * Math.cos(el) * 1100);
        o.scale.setScalar(130 + r() * 90);
        o.lookAt(0, 0, 0);
        o.updateMatrix();
        bi.setMatrixAt(i, o.matrix);
      }
      bi.renderOrder = -8;
      bi.frustumCulled = false;
      band.add(bi);
    }
    scene.add(band);

    // the cloud sea: a painted tile on a big bent plane, plus plump 3D cloud clusters standing on it (only the near ones are drawn)
    const sTex = keep(seaTex());
    sTex.repeat.set(9, 9);
    const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(2400, 2400, 40, 40)), keep(bend(new THREE.MeshBasicMaterial({ map: sTex }), 'skysea')));
    sea.rotation.x = -Math.PI / 2;
    sea.frustumCulled = false;
    scene.add(sea);
    const clumpN = 150;
    const clumps: { x: number; z: number; m: THREE.Matrix4 }[] = [];
    {
      const r = rng(61);
      const q = new THREE.Quaternion();
      for (let i = 0; clumps.length < clumpN && i < 2000; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 760;
        const x = Math.cos(a) * d, z = Math.sin(a) * d, s = 18 + r() * 22;
        clumps.push({ x, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, -2 + r() * 3, z), q.setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(s, s * 0.55, s)) });
      }
    }
    const clumpMat = keep(toon({ vertexColors: true, color: 0xffffff, emissive: new THREE.Color('#8a86ac'), emissiveIntensity: 0.5 }, 'skycl'));
    const clumpMesh = new THREE.InstancedMesh(keep(cloudGeo(5)), clumpMat, clumpN);
    clumpMesh.frustumCulled = false;
    scene.add(clumpMesh);

    // the islands (4 + home): one instanced draw each for the floating discs, trunks, big crowns, the ring's small crowns, puffs below
    const places: Place[] = [
      ...ISLANDS.map((i, k) => ({ id: i.id, x: i.x, z: i.z, r: i.r, crown: i.crown, subs: i.subs.map((s) => s.crown), fan: k, tag: 4 + k, ...LOOKS[i.id] })),
      { id: 'home', x: HOME_ISLAND.x, z: HOME_ISLAND.z, r: HOME_ISLAND.r, crown: '#74c75a', subs: ring.slice(0, 8).map((t) => CROWNS[(CATEGORY_BY_ID.get(t.categoryId) ?? 0) % CROWNS.length]), fan: -1, tag: 8, ...LOOKS.home },
    ];
    const islMesh = new THREE.InstancedMesh(keep(floatIslandGeo(3)), keep(toon({ vertexColors: true }, 'skyisl')), places.length);
    const trunkMesh = new THREE.InstancedMesh(keep(trunkGeo()), keep(toon({ color: new THREE.Color('#d39447') }, 'skytr')), places.length);
    const crownMat = keep(leafy(toon({ color: 0xffffff, vertexColors: true }, 'skycr'), 9, 'skycr'));
    const bigCrown = new THREE.InstancedMesh(keep(crownGeo(3)), crownMat, places.length);
    const smallCrown = new THREE.InstancedMesh(keep(crownGeoLo(5)), crownMat, places.length * 8);
    const puffMesh = new THREE.InstancedMesh(keep(cloudGeo(7)), clumpMat, places.length * 7);
    const bushMesh = new THREE.InstancedMesh(keep(bushGeo()), keep(leafy(toon({ color: new THREE.Color('#62c44e'), vertexColors: true }, 'skybu'), 7, 'skybu')), places.length * 8);
    type Inst = { mesh: THREE.InstancedMesh; i: number; base: THREE.Matrix4; place: number; colour: THREE.Color | null };
    const insts: Inst[] = [];
    const counters = new Map<THREE.InstancedMesh, number>();
    const put = (mesh: THREE.InstancedMesh, place: number, pos: THREE.Vector3, yaw: number, scl: THREE.Vector3, colour?: string) => {
      const i = counters.get(mesh) ?? 0;
      counters.set(mesh, i + 1);
      const base = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), scl);
      mesh.setMatrixAt(i, base);
      const c = colour ? new THREE.Color(colour) : null;
      if (c) mesh.setColorAt(i, c);
      insts.push({ mesh, i, base, place, colour: c });
    };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    places.forEach((p, k) => {
      const r = rng(k * 17 + 3);
      put(islMesh, k, V(p.x, ISLAND_TOP, p.z), r() * 6, V(p.r * p.shape[0], p.r * 0.72, p.r * p.shape[1]), p.tint);
      put(trunkMesh, k, V(p.x, ISLAND_TOP, p.z), r() * 6, V(BIG_H * 1.3, BIG_H, BIG_H * 1.3));
      put(bigCrown, k, V(p.x, ISLAND_TOP, p.z), r() * 6, V(BIG_H * 1.2, BIG_H, BIG_H * 1.2), p.crown);
      for (let j = 0; j < 8; j++) {
        const a = ((22.5 + j * 45) * Math.PI) / 180, d = p.r * 0.66;
        const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
        const col = p.subs[j] ?? '#8fd06e';
        // from this high the small trees' trunks hardly show: crowns only, set low (saves ~8k triangles)
        put(smallCrown, k, V(x, ISLAND_TOP - SMALL_H * 0.3, z), r() * 6, V(SMALL_H * 1.25, SMALL_H, SMALL_H * 1.25), col);
      }
      // plump bushes round the rim (between the ring trees)
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * Math.PI * 2 + Math.PI / 8 + 0.1 + r() * 0.2, d = p.r * (0.82 + r() * 0.08), s = 2.2 + r() * 1.4;
        put(bushMesh, k, V(p.x + Math.cos(a) * d, ISLAND_TOP, p.z + Math.sin(a) * d), r() * 6, V(s * 1.4, s * 1.2, s * 1.4));
      }
      for (let j = 0; j < 7; j++) {
        const a = (j / 7) * Math.PI * 2 + r(), d = j === 0 ? 0 : p.r * (0.45 + r() * 0.35);
        const s = j === 0 ? p.r * 0.55 : p.r * (0.3 + r() * 0.18);
        put(puffMesh, k, V(p.x + Math.cos(a) * d, ISLAND_TOP - p.r * (j === 0 ? 0.62 : 0.38 + r() * 0.12), p.z + Math.sin(a) * d), r() * 6, V(s, s * 0.6, s));
      }
    });
    for (const m of [islMesh, trunkMesh, bigCrown, smallCrown, puffMesh, bushMesh]) {
      m.count = counters.get(m) ?? 0;
      m.frustumCulled = false;
      scene.add(m);
    }

    // soft altitude shadows on the cloud sea (islands, the flier)
    const blobs = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(blobTex()), color: new THREE.Color('#8f88c8'), transparent: true, opacity: 0.32, depthWrite: false }), 'skybl')), places.length + 1);
    blobs.frustumCulled = false;
    blobs.renderOrder = 1;
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    places.forEach((p, k) => blobs.setMatrixAt(k, new THREE.Matrix4().compose(V(p.x + 6, 0.6, p.z + 8), flat, V(p.r * 2.3, p.r * 2.1, 1))));
    scene.add(blobs);

    // mid-air painted clouds (between the flier and the islands): they slide by below you and give the height its depth; kept off the
    // islands so a fan is never hidden; extra ones round the start for the lift-off (you rise up through them)
    const midTex = keep(bigCloudTex());
    const mids: { x: number; y: number; z: number; s: number }[] = [];
    const midQ = new THREE.Quaternion();
    {
      const r = rng(71);
      for (let i = 0; mids.length < 60 && i < 3000; i++) {
        const a = r() * Math.PI * 2, d = 60 + Math.sqrt(r()) * 620;
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (places.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 48)) continue;
        mids.push({ x, y: 40 + r() * 40, z, s: 40 + r() * 44 });
      }
      if (intro) for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + r() * 0.4, d = 16 + r() * 22;
        mids.push({ x: st.x + Math.cos(a) * d, y: ISLAND_TOP + 14 + r() * 60, z: st.z + Math.sin(a) * d - 10, s: 30 + r() * 24 });
      }
    }
    const midMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.5)), keep(bend(new THREE.MeshBasicMaterial({ map: midTex, transparent: true, alphaTest: 0.05, depthWrite: false, opacity: 0.92 }), 'skymid')), mids.length);
    {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PITCH * 0.6, 0, 0));
      mids.forEach((c, i) => midMesh.setMatrixAt(i, new THREE.Matrix4().compose(V(c.x, c.y, c.z), q, V(c.s, c.s, 1))));
      midQ.copy(q);
      midMesh.frustumCulled = false;
      midMesh.renderOrder = 2;
      scene.add(midMesh);
    }
    // low cloud banks lying on the sea (painted, overlapping, drifting slowly the other way): the sea reads as layers of cloud, not a floor
    const banks: { x: number; z: number; s: number; y: number; rot: number }[] = [];
    {
      const r = rng(83);
      for (let i = 0; i < 46; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 720;
        banks.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, s: 90 + r() * 110, y: 3 + r() * 6, rot: (r() - 0.5) * 0.6 });
      }
    }
    const bankMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.62)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(bankTex()), transparent: true, depthWrite: false, opacity: 0.85 }), 'skybank')), banks.length);
    bankMesh.frustumCulled = false;
    bankMesh.renderOrder = 0;
    scene.add(bankMesh);
    // a cute ambient life layer: a few painted butterflies drifting on lazy loops between the islands (one draw)
    const flyTex = keep(butterflyTex());
    const fliers: { cx: number; cz: number; y: number; R: number; w: number; ph: number; s: number }[] = [];
    {
      const r = rng(97);
      for (let i = 0; i < 16; i++) {
        const a = r() * Math.PI * 2, d = 40 + Math.sqrt(r()) * 420;
        fliers.push({ cx: Math.cos(a) * d, cz: Math.sin(a) * d, y: 62 + r() * 36, R: 18 + r() * 40, w: (0.12 + r() * 0.12) * (r() < 0.5 ? -1 : 1), ph: r() * 6.28, s: 3.2 + r() * 1.6 });
      }
    }
    const flyMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(bend(new THREE.MeshBasicMaterial({ map: flyTex, transparent: true, alphaTest: 0.3, depthWrite: false, side: THREE.DoubleSide }), 'skyfly')), fliers.length);
    fliers.forEach((_, i) => flyMesh.setColorAt(i, new THREE.Color(['#ffd1e0', '#fff1b8', '#d9ccff', '#c8f0e0'][i % 4])));
    flyMesh.frustumCulled = false;
    flyMesh.renderOrder = 4;
    scene.add(flyMesh);

    // the cards: each island's uchiwa (with its word) beside the big crown, and a wooden name tag on its front rim; camera-facing, never
    // smaller than a minimum share of the screen, so the words read from far away (one instanced draw from one atlas)
    const cards: { place: number; cell: number; kind: 'fan' | 'tag' }[] = [];
    places.forEach((p, k) => {
      if (p.fan >= 0) cards.push({ place: k, cell: p.fan, kind: 'fan' });
      cards.push({ place: k, cell: p.tag, kind: 'tag' });
    });
    const cGeo = keep(new THREE.PlaneGeometry(1, 1));
    const aCell = new THREE.InstancedBufferAttribute(new Float32Array(cards.length), 1);
    cards.forEach((c, i) => aCell.setX(i, c.cell));
    cGeo.setAttribute('aCell', aCell);
    const cMat = keep(new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.35, depthWrite: false, depthTest: false, fog: false }));
    cMat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (uv + vec2(mod(aCell, ${ATLAS_COLS}.0), ${ATLAS_ROWS - 1}.0 - floor(aCell / ${ATLAS_COLS}.0))) * vec2(${(1 / ATLAS_COLS).toFixed(4)}, ${(1 / ATLAS_ROWS).toFixed(4)});\n#endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec4 sampledDiffuseColor = texture2D( map, vMapUv, -0.6 );\n  diffuseColor *= sampledDiffuseColor;');
    };
    cMat.customProgramCacheKey = () => 'skycards';
    const cardMesh = new THREE.InstancedMesh(cGeo, cMat, cards.length);
    cardMesh.frustumCulled = false;
    cardMesh.renderOrder = 5;
    cardMesh.visible = false;
    scene.add(cardMesh);
    void makeCardAtlas(ISLANDS.map((i) => i.word), [...ISLANDS.map((i) => i.word + 'の島'), 'マイホーム']).then((t) => {
      if (gone) return t.dispose();
      keep(t);
      cMat.map = t;
      cMat.needsUpdate = true;
      cardMesh.visible = true;
    });

    // the flier: the member lying on the winged Jupiter Bati (the planet-mini rig built into this scene, as in the meadow)
    const player = new THREE.Group();
    scene.add(player);
    let mini: { tick?: (dt: number) => void; dispose: () => void } | null = null;
    void import('@/components/lab/planetmini/scene').then(async ({ createPlanetMini }) => {
      if (gone) return;
      const a = createPlanetMini(document.createElement('canvas'), { member, planet: 'jupiter', clip: 'planet', view: 'behind', partner: true, ink: false, nofan: true, speed: 1, embed: true });
      await a.ready;
      if (gone) return a.dispose();
      const root = a.root?.();
      if (root) {
        root.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(root);
        const h = Math.max(0.01, bb.max.y - bb.min.y);
        root.scale.setScalar(HERO_H / h);
        root.position.y = (-bb.min.y * HERO_H) / h;
        root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).side === THREE.BackSide) m.visible = false; });
        player.add(root);
      }
      mini = a;
      show();
    });
    const fx = createBrushFx(scene, keep);

    // ---- frame loop ----
    const W = () => renderer.domElement.clientWidth || window.innerWidth, H = () => renderer.domElement.clientHeight || window.innerHeight;
    const resize = () => {
      renderer.setSize(W(), H(), false);
      cam.aspect = W() / H();
      cam.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);
    const focus = new THREE.Vector3(st.x, 0, st.z - AHEAD);
    const v3 = new THREE.Vector3(), mm = new THREE.Matrix4(), tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3();
    let landedOnce = false;
    const bankE = new THREE.Euler();
    let raf = 0, last = performance.now(), fps = 60, frames = 0, fpsT = 0, lastCalls = 0, lastTris = 0, introT = intro ? 0 : 1, flapK = 1, sparkT = 0, cullT = 0;
    renderer.info.autoReset = false;
    const smooth = (k: number) => k * k * (3 - 2 * k);
    const side = places.map(() => 0);
    const near = places.map(() => true);
    const slot = new Map<THREE.InstancedMesh, number>();
    const FAR = QP('skyfar', 420);
    const cardSize = (c: (typeof cards)[number], d: number) => (c.kind === 'fan' ? Math.max(12, d * QP('minfan', 0.062)) : Math.max(12, d * 0.05));
    const cardPos = (c: (typeof cards)[number], bob: number) => {
      const p = places[c.place];
      // over this island, its fan steps aside (to the right of the flier) so it never covers the figure
      if (c.kind === 'fan') return tmpP.set(p.x + p.r * 0.3 + side[c.place] * p.r * 0.12, ISLAND_TOP + BIG_H * 0.6 + bob, p.z + p.r * 0.12 - side[c.place] * p.r * 0.62);
      return tmpP.set(p.x, ISLAND_TOP - 3 + bob, p.z + p.r * 1.02);
    };
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      frames++;
      fpsT += dt;
      if (fpsT > 0.5) {
        fps = frames / fpsT;
        frames = 0;
        fpsT = 0;
        if (st.t > 2 && !DPR_Q && !document.hidden) {
          slow = fps < 45 ? slow + 1 : 0;
          fast = fps > 57 ? fast + 1 : 0;
          if (slow >= 4 && dprI < DPRS.length - 1) (slow = 0), dprI++, renderer.setPixelRatio(DPRS[dprI]), resize();
          else if (fast >= 12 && dprI > 0) (fast = 0), dprI--, renderer.setPixelRatio(DPRS[dprI]), resize();
        }
      }
      // the lift-off: ~2.2 s rising from just above the island up through the clouds to the cruising height (input waits)
      introT = Math.min(1, introT + dt / (CALM ? 0.8 : 2.2));
      const res = stepSky(st, introT < 0.6 ? { hold: false, dx: 0, dz: 0, amt: 0 } : inp.current, dt);
      if (res === 'landed' && !landedOnce) (landedOnce = true), landed.current(st.descend!.to);
      const ki = smooth(introT), kd = st.descend ? smooth(st.descend.k) : 0;
      // the descent stops well above the big crown (the wipe takes over there)
      const flyY = THREE.MathUtils.lerp(ISLAND_TOP + 3, FLY_Y, ki) - (FLY_Y - ISLAND_TOP - 36) * kd;
      const pitch = THREE.MathUtils.lerp(THREE.MathUtils.degToRad(24), PITCH, ki) - THREE.MathUtils.degToRad(6) * kd;
      const dist = THREE.MathUtils.lerp(30, DIST, ki) - 12 * kd;
      focus.lerp(v3.set(st.x, 0, st.z - AHEAD * (0.4 + 0.6 * ki)), 1 - Math.exp(-5 * dt));
      BEND.uFocus.value.set(focus.x, focus.z);
      const fy = flyY - DROP * ki * (1 - kd);
      if (!st.descend) st.look = skyLook() * ki;
      cam.position.set(focus.x, fy + Math.sin(pitch) * dist, focus.z + Math.cos(pitch) * dist);
      cam.lookAt(focus.x, fy, focus.z);
      sky.position.copy(cam.position);
      band.position.copy(cam.position);
      jup.position.copy(cam.position).add(v3.set(-260, 260, -1000));
      jup.lookAt(cam.position);
      const bob = Math.sin(st.t * 1.8) * 0.4;
      player.position.set(st.x, flyY + bob + bendY(st.x, st.z), st.z);
      player.rotation.y = Math.PI - st.face;
      {
        const sp = Math.hypot(st.vx, st.vz) / 24;
        const want = introT < 1 ? 2.4 : 0.9 + Math.min(1, sp) * 1.7;
        flapK += (want - flapK) * Math.min(1, dt * 3);
        mini?.tick?.(dt * flapK);
        // a few tiny silver paint dabs off the wings while gliding fast (no glow)
        if ((sp > 0.6 || introT < 1) && (sparkT -= dt) <= 0) {
          sparkT = 0.18;
          const right = v3.setFromMatrixColumn(cam.matrixWorld, 0);
          fx.sparkle([st.x - st.vx * 0.06, flyY + HERO_H * 0.35 + bendY(st.x, st.z), st.z - st.vz * 0.06], 2.2, right.x, right.z, 3);
        }
      }
      fx.update(dt, cam, null);
      // islands bob a little (all their instances), the cards keep a minimum screen size and face the camera
      // far islands (past FAR from the view, deep in the haze) drop their 3D pieces: only their fan and name tag stay, as flat cards
      places.forEach((p, k) => (near[k] = Math.hypot(p.x - focus.x, p.z - focus.z) - p.r < FAR));
      const meshes = [islMesh, trunkMesh, bigCrown, smallCrown, puffMesh, bushMesh];
      for (const m of meshes) slot.set(m, 0);
      for (const it of insts) {
        if (!near[it.place]) continue;
        const j = slot.get(it.mesh)!;
        slot.set(it.mesh, j + 1);
        it.base.decompose(tmpP, tmpQ, tmpS);
        if (!CALM) tmpP.y += Math.sin(st.t * 0.5 + it.place * 1.7) * 0.6;
        it.mesh.setMatrixAt(j, mm.compose(tmpP, tmpQ, tmpS));
        if (it.colour) it.mesh.setColorAt(j, it.colour);
      }
      for (const m of meshes) {
        m.count = slot.get(m)!;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
      places.forEach((p, k) => (side[k] += ((st.over === p.id && !st.descend ? 1 : 0) - side[k]) * Math.min(1, dt * 4)));
      cards.forEach((c, i) => {
        const p = cardPos(c, Math.sin(st.t * 0.5 + c.place * 1.7) * 0.6);
        const d = p.distanceTo(cam.position);
        // the descent: the cards give way (they would fill the screen as the camera comes down)
        const s = cardSize(c, d) * (1 - kd);
        // slid toward the camera so the crown never covers the fan; same place on the screen
        const pull = c.kind === 'fan' ? 14 : 4;
        p.lerp(cam.position, pull / d);
        cardMesh.setMatrixAt(i, mm.compose(p, cam.quaternion, tmpS.set(s * (1 - pull / d), s * (1 - pull / d), 1)));
      });
      cardMesh.instanceMatrix.needsUpdate = true;
      // the flier's soft shadow on the cloud banks, where it shows under the figure on the screen
      blobs.setMatrixAt(places.length, mm.compose(tmpP.set(st.x + 2, 9.5, st.z - skyLook(9.5) * ki + 3), flat, tmpS.set(18, 14, 1)));
      // wind: the mid-air clouds drift east, the low banks slowly west (parallax as you fly); wrapped round the sky
      const wrap = (v: number, c: number) => c + ((((v - c + 760) % 1520) + 1520) % 1520) - 760;
      mids.forEach((c, i) => midMesh.setMatrixAt(i, mm.compose(tmpP.set(wrap(c.x + st.t * 2.2, focus.x), c.y, c.z), midQ, tmpS.set(c.s, c.s, 1))));
      midMesh.instanceMatrix.needsUpdate = true;
      banks.forEach((c, i) => bankMesh.setMatrixAt(i, mm.compose(tmpP.set(wrap(c.x - st.t * 1.1, focus.x), c.y, c.z), tmpQ.setFromEuler(bankE.set(-Math.PI / 2, 0, c.rot)), tmpS.set(c.s, c.s, 1))));
      bankMesh.instanceMatrix.needsUpdate = true;
      fliers.forEach((f, i) => {
        const a = st.t * f.w + f.ph, flap = CALM ? 0.8 : 0.35 + 0.65 * Math.abs(Math.sin(st.t * 9 + f.ph));
        tmpP.set(f.cx + Math.cos(a) * f.R, f.y + Math.sin(st.t * 0.8 + f.ph) * 2, f.cz + Math.sin(a) * f.R);
        flyMesh.setMatrixAt(i, mm.compose(tmpP, cam.quaternion, tmpS.set(f.s * flap, f.s * 0.8, 1)));
      });
      flyMesh.instanceMatrix.needsUpdate = true;
      blobs.instanceMatrix.needsUpdate = true;
      if ((cullT -= dt) <= 0) {
        cullT = 0.3;
        let n = 0;
        for (const c of clumps) if (Math.hypot(c.x - focus.x, c.z - focus.z) < 260) clumpMesh.setMatrixAt(n++, c.m);
        clumpMesh.count = n;
        clumpMesh.instanceMatrix.needsUpdate = true;
      }
      renderer.info.reset();
      renderer.render(scene, cam);
      lastCalls = renderer.info.render.calls;
      lastTris = renderer.info.render.triangles;
    };
    loop();

    const proj = (x: number, y: number, z: number) => {
      v3.set(x, y + bendY(x, z), z).project(cam);
      const r = renderer.domElement.getBoundingClientRect();
      const front = v3.z < 1;
      return { x: r.left + ((v3.x + 1) / 2) * r.width, y: r.top + ((1 - v3.y) / 2) * r.height, front };
    };
    onView({
      pick(x, y) {
        let best: string | null = null, bd = 1e9;
        places.forEach((p) => {
          const c = proj(p.x, ISLAND_TOP + BIG_H * 0.5, p.z);
          const e = proj(p.x + p.r, ISLAND_TOP, p.z);
          const rad = Math.max(56, Math.abs(e.x - proj(p.x, ISLAND_TOP, p.z).x) * 1.35);
          const d = Math.hypot(c.x - x, c.y - y);
          if (c.front && d < rad && d < bd) (bd = d), (best = p.id);
        });
        return best;
      },
      anchor() {
        const p = proj(st.x, player.position.y - bendY(st.x, st.z) + 1, st.z);
        return { x: p.x, y: p.y };
      },
      project(id) {
        const p = places.find((q) => q.id === id);
        if (!p) return { x: 0, y: 0, front: false };
        return proj(p.x, ISLAND_TOP + BIG_H * 0.6, p.z);
      },
      stats: () => ({ calls: lastCalls, tris: lastTris, fps, dpr: DPRS[dprI] }),
    });
    (window as unknown as { __sky?: unknown }).__sky = { st, renderer, scene, cam };

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(showT);
      window.removeEventListener('resize', resize);
      mini?.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);
  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />;
}
