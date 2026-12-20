'use client';

import { lightMode } from '@/lib/perf/lightMode';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { STANDARD_DPR } from '@/lib/screen/screenClass';
import { setHandle } from '@/lib/debugHandle';
import { BEND, PAL, disposeToonRamp, bend, bendY, blobTex, bushGeo, cloudGeo, cloudTex, crownGeo, crownGeoLo, leafy, toon, trunkGeo } from '@/components/meadow/look';
import { CROWNS } from '@/components/meadow/MeadowCanvas';
import { CATEGORY_BY_ID } from '@/lib/trip3d/categoryTrees';
import { rng } from '@/lib/meadow/world';
import { HOME_ISLAND, ISLAND_BY_ID, islandsOf } from '@/lib/sky/islands';
import { CLOUD_Y, heroShadowAt } from '@/lib/sky/shadow';
import { SEA_ISLES, bigShellGeo, createSkySails, sandColour, sandDetail, seaMaterial, skyMastGeo, smallShellGeo } from '@/components/planet/reef/seaSky';
import { fieldFor, stepSky, type SkyInput, type SkyState } from '@/lib/sky/sky';
import { paritySpeed, updateLive, type FieldIsland } from '@/lib/sky/field';
import type { RingTree } from '@/lib/sky/ring';
import { butterflyTex, floatIslandGeo, paintTop, smallCrownGeo } from './skyLook';
import { CLOUD_STYLE, bankCard, cloudCard, seaTile } from './skyPaint';
import { FLAGS, brushCliff, createBrushFx, hullOf, loadPaintTex, type PaintTex } from '@/components/meadow/extras';
import { createUchiwaSprites } from '@/components/meadow/uchiwaSprites';
import { paletteOf } from '@/components/meadow/plazaFx';
import { ISLE_DAB, ISLE_FX_K, RISE_LEAD, RISE_S, SINK_S, islandLife } from '@/lib/sky/rise';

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
  /** a world point (flat sky coordinates) on the screen (CSS px), and whether it is in front of the camera */
  project: (x: number, y: number, z: number) => { x: number; y: number; front: boolean };
  stats: () => { calls: number; tris: number; fps: number; dpr: number; live: number };
};

// the camera rig and the cruise speed live in ./skyCam (light: SkyLab uses them without loading this renderer)
import { AHEAD, DIST, DROP, FOV, PITCH, QV } from './skyCam';
export { FLY_Y, ISLAND_TOP, skyCruise, skyLook } from './skyCam';
import { FLY_Y, ISLAND_TOP, skyLook } from './skyCam';
import { currentPlanet, riderForm, skyOf } from '@/lib/planet/current';
import { discColour, planetDiscTex, tintGround } from '@/components/planet/worldLook';
const HERO_H = 4.8;
const BIG_H = 15;
const SMALL_H = 4;
const QP = (k: string, d: number) => Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : '') || d;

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

export function SkyCanvas({ st, inp, member, intro, ring, onView, onLanded, hold = false }: { st: SkyState; inp: React.MutableRefObject<SkyInput>; member: string; intro: boolean; ring: RingTree[]; onView: (v: SkyView) => void; onLanded: (to: string) => void; /** preloaded under the plaza (seamless lift-off): build and draw a few frames (shaders compiled, rider in), then hold still until shown */ hold?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const holdRef = useRef(hold);
  holdRef.current = hold;
  const landed = useRef(onLanded);
  landed.current = onLanded;
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // audit #4: reading every program's info log made each shader compile wait right there (~0.35 s per entry); only with ?debug=1
    renderer.debug.checkShaderErrors = QP('debug', 0) === 1;
    // pixel ratio: ?dpr= fixes it; else start at the device's (max 2) and step down while the frame rate is low, back up when there is room
    // (like the meadow: down after ~2 s under 45 fps, up after ~6 s over 57)
    const DPR_Q = QP('dpr', 0);
    const DPRS = DPR_Q ? [DPR_Q] : [Math.min(STANDARD_DPR, window.devicePixelRatio || 1), 1.5, 1.25, 1, 0.85].filter((v, i, a) => v <= a[0] && a.indexOf(v) === i);
    let dprI = 0, slow = 0, fast = 0;
    renderer.setPixelRatio(DPRS[0]);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    // fades in once the flier is there (no empty sky flash on a cold start; the lift-off clouds cover it otherwise)
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;opacity:0;transition:opacity .5s';
    let shown = false;
    const show = () => ((shown = true), (renderer.domElement.style.opacity = '1'));
    const showT = window.setTimeout(show, 4000);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PAL.skyMid);
    // the fog is the horizon's own colour, so the cloud sea melts into the sky (no straight sea edge)
    scene.fog = new THREE.Fog(new THREE.Color(PAL.skyLow), 300, 900);
    // the sea trip: a pale sea haze toward the horizon (the pastel sky meets the water softly)
    if (skyOf().style === 'sea') scene.fog = new THREE.Fog(new THREE.Color('#e9efe0'), 200, 760);
    const cam = new THREE.PerspectiveCamera(FOV, 1, 1, 2200);
    const disposables: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
    let gone = false;
    const SKY_BEND = QP('skybend', 0.0009);
    BEND.uBend.value = SKY_BEND;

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
    const jup = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: keep(planetDiscTex({ styleable: true })), color: discColour(), transparent: true, fog: false, depthWrite: false })));
    jup.scale.setScalar(150);
    jup.renderOrder = -7;
    scene.add(jup);
    const band = new THREE.Group();
    {
      const r = rng(23);
      const bi = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.625)), keep(new THREE.MeshBasicMaterial({ map: keep(cloudCard(CLOUD_STYLE, 23)), transparent: true, depthWrite: false, depthTest: false, fog: false })), 36);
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

    // ---- the endless field (lib/sky/field.ts), drawn round an ORIGIN that moves in 2000-unit steps with you (float precision far out):
    // every world position below is written relative to it (R / RZ)
    const field = fieldFor(st.seed);
    const O = { x: Math.round(st.x / 2000) * 2000, z: Math.round(st.z / 2000) * 2000 };
    const R = (x: number) => x - O.x, RZ = (z: number) => z - O.z;
    // the planet's exploration look (design/spec/sea-explore.md): Jupiter's cloud sky, or Mercury's open sea ('sea': islands sit in the
    // water, shells and sails instead of trees and uchiwa)
    const SKY = skyOf(), SEA = SKY.style === 'sea', PISLANDS = islandsOf(SKY.islands);
    const CELL = new Map(PISLANDS.map((i, k) => [i.id, k] as const));
    /** the sea surface (sea style): just under the island tops, so the islands stand in the water */
    const SEA_Y = SEA ? ISLAND_TOP - 2.6 : 0;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

    // the cloud sea: a painted tile on a big bent plane that follows you in whole tiles (so the paint stays put), plus plump 3D cloud
    // clusters standing on it (a wrapped set round you, only the near ones drawn)
    const SEA_TILE = 2400 / 18;
    const sTex = keep(seaTile(CLOUD_STYLE));
    sTex.repeat.set(18, 18);
    // sea style: the plaza's painted water tile over a depth colour (shallows round the live islands, foam lines, sea-glass dabs)
    const seaM = SEA ? seaMaterial(null, 1 / 64) : null;
    if (seaM) void loadPaintTex('c', 'ground').then((t) => { if (t && !gone) (keep(t.tex), seaM.setTile(t)); });
    const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(2400, 2400, 40, 40)), keep(seaM ? bend(seaM.mat, 'skyseasea') : bend(new THREE.MeshBasicMaterial({ map: sTex }), 'skysea')));
    sea.rotation.x = -Math.PI / 2;
    sea.frustumCulled = false;
    scene.add(sea);
    const clumpN = 150;
    const clumps: { x: number; z: number; y: number; s: number; rot: number }[] = [];
    {
      const r = rng(61);
      for (let i = 0; i < clumpN; i++) clumps.push({ x: (r() - 0.5) * 1520, z: (r() - 0.5) * 1520, y: -2 + r() * 3, s: 18 + r() * 22, rot: r() * 6 });
    }
    const clumpMat = keep(toon({ vertexColors: true, color: 0xffffff, emissive: new THREE.Color('#8a86ac'), emissiveIntensity: 0.5 }, 'skycl'));
    const clumpMesh = new THREE.InstancedMesh(keep(cloudGeo(5)), clumpMat, clumpN);
    clumpMesh.frustumCulled = false;
    clumpMesh.visible = !SEA;
    scene.add(clumpMesh);

    // the islands: at most MAX_REAL live 3D islands (+ home), one instanced draw each for the floating discs, trunks, big crowns, the
    // ring's small crowns, puffs below, bushes; the rest of the field round you shows as flat cards (fan + name tag)
    const MAX_REAL = 7, CAP = MAX_REAL + 1;
    const islMat = keep(toon({ vertexColors: true }, 'skyisl'));
    tintGround(islMat);
    // (sea style: plain painted sand; the brush shader drew sunburst stripes across the flat top)
    if (FLAGS.paint && !SEA) brushCliff(islMat);
    // the meadow's ground paint (the ink-wash set c, colour-preserving) on the grass top
    if (SEA) {
      const sd = sandDetail();
      keep(sd.tex);
      paintTop(islMat, sd, 1.4);
    }
    if (!SEA) void loadPaintTex('c', 'ground').then((pt) => { if (pt && !gone) (keep(pt.tex), paintTop(islMat, pt, 1.6), (islMat.needsUpdate = true)); });
    const ISLE_OLD = new URLSearchParams(window.location.search).get('skyisle') === 'old';
    const ISLE_DEPTH = ISLE_OLD ? 0.72 : QP('skyisledepth', 1);
    const islMesh = new THREE.InstancedMesh(keep(floatIslandGeo(3, SEA ? 44 : 24, ISLE_OLD, SEA ? sandColour : undefined, SEA ? -0.24 : undefined, SEA ? 3 : 1)), islMat, CAP);
    const trunkMesh = new THREE.InstancedMesh(keep(trunkGeo()), keep(toon({ color: new THREE.Color('#d39447') }, 'skytr')), CAP);
    const crownMat = keep(leafy(toon({ color: 0xffffff, vertexColors: true }, 'skycr'), FLAGS.paint ? 15 : 9, FLAGS.paint ? 'skycrp' : 'skycr'));
    const bigCrown = new THREE.InstancedMesh(keep(crownGeoLo(3)), crownMat, CAP);
    const smallCrown = new THREE.InstancedMesh(keep(smallCrownGeo()), crownMat, CAP * 8);
    const puffMesh = new THREE.InstancedMesh(keep(cloudGeo(7)), clumpMat, CAP * 9);
    const bushMesh = new THREE.InstancedMesh(keep(bushGeo()), keep(leafy(toon({ color: new THREE.Color('#62c44e'), vertexColors: true }, 'skybu'), 7, 'skybu')), CAP * 8);
    // flowers and path stones (small painted dots, one draw): every island gets a few, home gets the meadow's busy look
    const dotMesh = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 0)), keep(toon({ color: 0xffffff }, 'skydot')), CAP * 6 + 48);
    // sea style: one big shell per island (tinted), small shells round it, a driftwood mast (its sail drawn below, one atlas draw)
    const shellMat = keep(toon({ color: 0xffffff, vertexColors: true }, 'skyshell'));
    const shellMesh = new THREE.InstancedMesh(keep(SEA ? bigShellGeo('conch') : new THREE.BufferGeometry()), shellMat, CAP);
    const smallShell = new THREE.InstancedMesh(keep(SEA ? smallShellGeo() : new THREE.BufferGeometry()), shellMat, CAP * 8);
    const mastMesh = new THREE.InstancedMesh(keep(SEA ? skyMastGeo() : new THREE.BufferGeometry()), keep(toon({ color: 0xffffff, vertexColors: true }, 'skymast')), CAP);
    // sea style: the bushes are coral lumps
    if (SEA) (bushMesh.material as THREE.MeshToonMaterial).color.set('#f9b0a6');
    const MAST_K = 12;
    const sails = SEA ? createSkySails(keep, PISLANDS.map((i) => i.word), CAP) : null;
    if (sails) (bend(sails.mesh.material as THREE.Material, 'skysail'), scene.add(sails.mesh));
    // sea style (owner 12/19): the islet's own outline laid flat on the water twice, a pale shallow-water ring and a white foam rim hugging
    // the sand, so the edge reads as wet sand running into surf rather than a thin wall standing in the sea (+2 draws, ~2 x 2.6k tris)
    const rimGeo = SEA ? keep(floatIslandGeo(3, 44, ISLE_OLD, sandColour, -0.24, 3)) : new THREE.BufferGeometry();
    // (flat paint, unlit, bent with the globe like the sea: the toon ramp turned the flat rings grey. The shallows are a light veil over the painted water, so its caustics show)
    const foamMesh = new THREE.InstancedMesh(rimGeo, keep(bend(new THREE.MeshBasicMaterial({ color: new THREE.Color('#fffcf4') }), 'skyfoam')), SEA ? CAP : 0);
    const shallowMesh = new THREE.InstancedMesh(rimGeo, keep(bend(new THREE.MeshBasicMaterial({ color: new THREE.Color('#f4fff9'), transparent: true, opacity: 0.38, depthWrite: false }), 'skyshallow')), SEA ? CAP : 0);
    const meshes = [islMesh, trunkMesh, bigCrown, smallCrown, puffMesh, bushMesh, dotMesh, shellMesh, smallShell, mastMesh, foamMesh, shallowMesh];
    for (const m of meshes) {
      m.count = 0;
      m.frustumCulled = false;
      scene.add(m);
    }
    // the meadow's soft brown outline (inverted hulls) on the island rims and big crowns: +2 draws
    // (sea style: no hull on the islets: a dark line round a sandbank read as a cut-out; the wet sand edge and the foam line draw the edge)
    const hulls: [THREE.InstancedMesh, THREE.InstancedMesh][] = FLAGS.outline && !SEA ? [[islMesh, hullOf(islMesh, 0.012, 'skyisl', keep)], [bigCrown, hullOf(bigCrown, 0.02, 'skybc', keep)]] : [];
    for (const [, h] of hulls) (h.frustumCulled = false), scene.add(h);
    // ?islandcloud=1 (default) / 0: soft painted cloud cards hugging each island's underside and rim (one draw, 2 triangles a card)
    const ISLE_CLOUD = new URLSearchParams(window.location.search).get('islandcloud') !== '0';
    const iclN = CAP * 7;
    const iclMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.5)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(cloudCard(CLOUD_STYLE, 77, 256, 128)), transparent: true, depthWrite: false }), 'skyicl')), iclN);
    iclMesh.frustumCulled = false;
    iclMesh.renderOrder = 3;
    iclMesh.count = 0;
    iclMesh.visible = ISLE_CLOUD && !SEA;
    scene.add(iclMesh);
    type Inst = { mesh: THREE.InstancedMesh; base: THREE.Matrix4; colour: THREE.Color | null };
    type Spot = { id: string; identity: string | null; x: number; z: number; r: number; ph: number };
    const homeSpot: Spot = { id: 'home', identity: null, x: HOME_ISLAND.x, z: HOME_ISLAND.z, r: HOME_ISLAND.r, ph: 0 };
    const specs = new Map<string, Inst[]>();
    /** one island's instances (world coordinates), deterministic from its seed and identity; cached while it is live */
    const specOf = (p: Spot & { v?: FieldIsland['v'] }): Inst[] => {
      let out = specs.get(p.id);
      if (out) return out;
      out = [];
      const list = out;
      const r = rng(Math.abs(Math.round(p.x * 7.13 + p.z * 3.71)) + 11);
      const idt = p.identity ? ISLAND_BY_ID.get(p.identity) : null;
      const look = LOOKS[p.identity ?? 'home'] ?? LOOKS.home;
      const v = p.v ?? { hue: 0, sx: 1, sz: 1, rot: 0, puffs: 6 };
      const put = (mesh: THREE.InstancedMesh, pos: THREE.Vector3, yaw: number, scl: THREE.Vector3, colour?: string | THREE.Color) =>
        list.push({ mesh, base: new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), scl), colour: colour ? new THREE.Color(colour) : null });
      // the meadow's own ground and cliff colours on every island (client: one paint for all grounds); variety from the outline and the trees
      const tint = new THREE.Color('#ffffff');
      put(islMesh, V(p.x, ISLAND_TOP, p.z), v.rot, V(p.r * look.shape[0] * v.sx, p.r * ISLE_DEPTH, p.r * look.shape[1] * v.sz), tint);
      const subs = idt ? idt.subs.map((x) => x.crown) : ring.slice(0, 8).map((t) => CROWNS[(CATEGORY_BY_ID.get(t.categoryId) ?? 0) % CROWNS.length]);
      if (SEA) {
        // the rim: shallows (1.22x, just above the sea) and foam (1.06x, above the shallows), both flat, the islet's own outline and turn
        const ix = p.r * look.shape[0] * v.sx, iz = p.r * look.shape[1] * v.sz;
        put(shallowMesh, V(p.x, SEA_Y + 0.15, p.z), v.rot, V(ix * 1.22, 0.001, iz * 1.22));
        put(foamMesh, V(p.x, SEA_Y + 0.3, p.z), v.rot, V(ix * 1.06, 0.001, iz * 1.06));
        // the island's big shell (home: My Island's pink conch, bigger), its mast and sail on the east side, small shells round it
        const sh = p.id === 'home' ? 13 : 11;
        put(shellMesh, V(p.x - p.r * 0.08, ISLAND_TOP, p.z - p.r * 0.05), 0.35 + r() * 0.3, V(sh, sh, sh), new THREE.Color(idt ? idt.crown : '#ffc4d4').lerp(new THREE.Color('#ffffff'), 0.62));
        if (idt) put(mastMesh, V(p.x + p.r * 0.36, ISLAND_TOP, p.z + p.r * 0.1), 0, V(MAST_K, MAST_K, MAST_K));
        // small shells in 3 little clusters near the rim (not an even ring), sizes mixed
        for (let j = 0; j < 8; j++) {
          const cl = j % 3, a = (cl * 2.1 + 0.6 + v.rot) + (r() - 0.5) * 0.5, d = p.r * (0.6 + r() * 0.22), sc = 2.2 + r() * 2.2;
          put(smallShell, V(p.x + Math.cos(a) * d, ISLAND_TOP - 0.2, p.z + Math.sin(a) * d), r() * 6, V(sc, sc, sc), new THREE.Color(subs[j] ?? '#f6c2c8').lerp(new THREE.Color('#ffffff'), 0.4));
        }
      } else {
      put(trunkMesh, V(p.x, ISLAND_TOP, p.z), r() * 6, V(BIG_H * 1.3, BIG_H, BIG_H * 1.3));
      put(bigCrown, V(p.x, ISLAND_TOP, p.z), r() * 6, V(BIG_H * 1.2, BIG_H, BIG_H * 1.2), new THREE.Color(idt ? idt.crown : '#74c75a').offsetHSL(v.hue * 0.6, 0, 0));
      for (let j = 0; j < 8; j++) {
        const a = ((22.5 + j * 45) * Math.PI) / 180 + v.rot * 0.1, d = p.r * 0.66;
        // from this high the small trees' trunks hardly show: crowns only, set low
        put(smallCrown, V(p.x + Math.cos(a) * d, ISLAND_TOP - SMALL_H * 0.3, p.z + Math.sin(a) * d), r() * 6, V(SMALL_H * 1.25, SMALL_H, SMALL_H * 1.25), subs[j] ?? '#8fd06e');
      }
      }
      // (sea style: 2 coral lumps, the triangle budget)
      for (let j = 0; j < (SEA ? 2 : 4); j++) {
        const a = (j / 4) * Math.PI * 2 + Math.PI / 8 + 0.1 + r() * 0.2, d = p.r * (0.82 + r() * 0.08), sc = 1.3 + r() * 0.8;
        put(bushMesh, V(p.x + Math.cos(a) * d, ISLAND_TOP, p.z + Math.sin(a) * d), r() * 6, V(sc * 1.4, sc * 1.2, sc * 1.4));
      }
      // flowers in the grass (pink / white / butter, like the meadow's)
      const FL = ['#f6b6cf', '#ffffff', '#ffe08a', '#f9c7a8'];
      const nf = p.id === 'home' ? 26 : 6;
      for (let j = 0; j < nf; j++) {
        const a = r() * Math.PI * 2, d = p.r * (0.28 + r() * 0.6), sc = 0.42 + r() * 0.22;
        put(dotMesh, V(p.x + Math.cos(a) * d, ISLAND_TOP + 0.25, p.z + Math.sin(a) * d), r() * 6, V(sc, sc * 0.7, sc), FL[j % 4]);
      }
      if (p.id === 'home') {
        // home seen from the sky matches the meadow (client): the path from My Tree to the south gate (sand stones), more bushes round
        // the rim, the gate arch's two posts
        for (let j = 0; j < 9; j++) {
          const t = j / 8, w = Math.sin(t * 3.2) * 1.6;
          put(dotMesh, V(p.x + w, ISLAND_TOP + 0.05, p.z + 4 + t * p.r * 0.8), r() * 6, V(1.9, 0.18, 1.5), '#e7c28a');
        }
        for (let j = 0; j < 6; j++) {
          const a = (j / 6) * Math.PI * 2 + 0.3 + r() * 0.2, d = p.r * (0.86 + r() * 0.06), sc = 1.1 + r() * 0.7;
          if (Math.abs(Math.sin(a) - 1) < 0.12) continue;
          put(bushMesh, V(p.x + Math.cos(a) * d, ISLAND_TOP, p.z + Math.sin(a) * d), r() * 6, V(sc * 1.4, sc * 1.2, sc * 1.4));
        }
        for (const sx of [-1, 1]) put(dotMesh, V(p.x + sx * 2.4, ISLAND_TOP + 1.6, p.z + p.r * 0.9), 0, V(0.5, 1.8, 0.5), '#a8673c');
      }
      // its own cloud ring underneath (count and spread vary per island); none at sea (the island stands in the water)
      const np = SEA ? 0 : Math.min(4, v.puffs - 1);
      for (let j = 0; j < np; j++) {
        const a = (j / np) * Math.PI * 2 + r(), d = j === 0 ? 0 : p.r * (0.45 + r() * 0.4);
        const sc = j === 0 ? p.r * 0.55 : p.r * (0.26 + r() * 0.2);
        put(puffMesh, V(p.x + Math.cos(a) * d, ISLAND_TOP - p.r * (j === 0 ? 1.3 : 0.72 + r() * 0.16), p.z + Math.sin(a) * d), r() * 6, V(sc, sc * 0.6, sc));
      }
      specs.set(p.id, list);
      return list;
    };

    // soft altitude shadows on the cloud sea (live islands, the flier)
    const blobs = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(blobTex()), color: new THREE.Color('#ffffff'), transparent: true, opacity: 0.32, depthWrite: false }), 'skybl')), CAP + 2);
    // per-instance colour: the islands' lilac altitude shadows and the flier's own darker one share this one draw (the explore scene's budget)
    blobs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((CAP + 2) * 3), 3);
    const BLOB_COL = new THREE.Color(SEA ? '#3f8f95' : '#8f88c8'), HERO_SH_COL = new THREE.Color(SEA ? '#1f6f76' : '#2d6a2a');
    blobs.frustumCulled = false;
    blobs.renderOrder = 1;
    // at sea the blobs are the pale shallows round the islands (and the flier's soft shadow on the water)
    if (SEA) (blobs.material as THREE.MeshBasicMaterial).opacity = 0.22;
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    scene.add(blobs);

    // mid-air painted clouds (between the flier and the islands): they slide by below you and give the height its depth (a wrapped set
    // round you); extra ones round the start for the lift-off (you rise up through them)
    const midTex = keep(cloudCard(CLOUD_STYLE, 53));
    const mids: { x: number; y: number; z: number; s: number; fixed?: boolean }[] = [];
    const midQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PITCH * 0.6, 0, 0));
    {
      const r = rng(71);
      for (let i = 0; i < 56; i++) mids.push({ x: (r() - 0.5) * 1520, y: 30 + r() * 24, z: (r() - 0.5) * 1520, s: 22 + r() * 26 });
      if (intro) for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + r() * 0.4, d = 16 + r() * 22;
        mids.push({ x: st.x + Math.cos(a) * d, y: ISLAND_TOP + 14 + r() * 60, z: st.z + Math.sin(a) * d - 10, s: 30 + r() * 24, fixed: true });
      }
    }
    const midMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.5)), keep(bend(new THREE.MeshBasicMaterial({ map: midTex, transparent: true, alphaTest: 0.02, depthWrite: false, opacity: 0.78 }), 'skymid')), mids.length);
    midMesh.frustumCulled = false;
    midMesh.renderOrder = 2;
    scene.add(midMesh);
    // low cloud banks lying on the sea (painted, overlapping, drifting slowly the other way): the sea reads as layers of cloud, not a floor
    const banks: { x: number; z: number; s: number; y: number; rot: number }[] = [];
    {
      const r = rng(83);
      for (let i = 0; i < 46; i++) banks.push({ x: (r() - 0.5) * 1520, z: (r() - 0.5) * 1520, s: 90 + r() * 110, y: 3 + r() * 6, rot: (r() - 0.5) * 0.6 });
    }
    const bankMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.62)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(bankCard(CLOUD_STYLE)), transparent: true, depthWrite: false, opacity: 0.85 }), 'skybank')), banks.length);
    bankMesh.frustumCulled = false;
    bankMesh.renderOrder = 0;
    bankMesh.visible = !SEA;
    scene.add(bankMesh);
    // a cute ambient life layer: a few painted butterflies drifting on lazy loops round you (one draw)
    const flyTex = keep(butterflyTex());
    const fliers: { cx: number; cz: number; y: number; R: number; w: number; ph: number; s: number }[] = [];
    {
      const r = rng(97);
      for (let i = 0; i < 16; i++) fliers.push({ cx: (r() - 0.5) * 1100, cz: (r() - 0.5) * 1100, y: 62 + r() * 36, R: 18 + r() * 40, w: (0.12 + r() * 0.12) * (r() < 0.5 ? -1 : 1), ph: r() * 6.28, s: 3.2 + r() * 1.6 });
    }
    const flyMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(bend(new THREE.MeshBasicMaterial({ map: flyTex, transparent: true, alphaTest: 0.3, depthWrite: false, side: THREE.DoubleSide }), 'skyfly')), fliers.length);
    fliers.forEach((_, i) => flyMesh.setColorAt(i, new THREE.Color(['#ffd1e0', '#fff1b8', '#d9ccff', '#c8f0e0'][i % 4])));
    flyMesh.frustumCulled = false;
    flyMesh.renderOrder = 4;
    scene.add(flyMesh);

    // the uchiwa: each live island's big tree holds its fan like the meadow's oshi trees (the painted cut-out sprites with the stretched
    // painted arm from the trunk, the bundled round font; components/meadow/uchiwaSprites). One sprite set, ONE draw: two slots per island
    // kind (the same kind never stands within MIN_SAME of itself, so two are enough in view); a slot follows the island it is lent to.
    // No signboards or name tags in the sky (client): the fan tells what an island is.
    // client (iPad): the sky fans were too big with an unnatural stretch: a sky hold, much thinner and longer arm, smaller fan.
    // ?skyfan=float (default: the fan floats beside the crown on a slim painted handle, a small gap from the tree, bobbing; client: no need
    // to touch the root in the open sky) | thin (a thin long arm from the trunk) | long (thinner, longer still) | old (the first sky hold)
    const FAN_MODE = new URLSearchParams(window.location.search).get('skyfan') ?? 'float';
    const HOLD = FAN_MODE === 'old' ? { scale: 6, slim: 0.22, reach: 1, float: false } : FAN_MODE === 'long' ? { scale: 3.4, slim: 0.55, reach: 2.8, float: false } : FAN_MODE === 'thin' ? { scale: 4, slim: 0.45, reach: 2.1, float: false } : { scale: 4.2, slim: 0.5, reach: 1, float: true };
    const FAN_SCALE = QP('skyfanscale', HOLD.scale);
    // the fan hangs right at the crown's edge (owner 12/19: it floated too far from its tree): just outside the crown's side, at
    // mid-crown height (was 0.45 / 0.95 tree heights); lab ?skyfanout=&skyfanup=
    const slots = [0, 1].flatMap(() => PISLANDS.map((i) => ({ identity: i.id, island: null as string | null, t: { x: 0, z: 0, h: BIG_H, word: i.word, scale: FAN_SCALE, y: ISLAND_TOP, hidden: true } })));
    let fans: Awaited<ReturnType<typeof createUchiwaSprites>> = null;
    if (!SEA) void createUchiwaSprites(keep, slots.map((sl) => sl.t), { slim: HOLD.slim, reach: HOLD.reach, float: HOLD.float, floatAt: [QP('skyfanout', 0.33), QP('skyfanup', 0.8)] }).then((u) => {
      if (!u || gone) return;
      fans = u;
      scene.add(u.group);
    });
    // what is round you, refreshed a few times a second: the live 3D islands (with hysteresis) and the card-only ones
    let live = new Set<string>();
    /** each drawn island's rise (k 0..1) / sink (out 0..1, -1 = staying): lib/sky/rise.ts */
    const life = new Map<string, { k: number; out: number; leaving: boolean; sp: Spot & { v?: FieldIsland['v'] }; fx: boolean }>();
    let firstRefresh = true;
    const RISE_FX = new URLSearchParams(window.location.search).get('riseFx') !== 'off';
    const ISLE_PAL = paletteOf(currentPlanet().id);
    /** lab ?risesec= slows the rise down for review */
    const RISE_SEC = QP('risesec', RISE_S);
    /** light mode (lib/perf/lightMode): one stroke event per island instead of three */
    const LIGHT = lightMode();
    /** the strokes lead the island by this much (lib/sky/rise.ts RISE_LEAD; lab ?riseLead=<ms>) */
    const LEAD = CALM ? 0 : QP('riseLead', RISE_LEAD * 1000) / 1000;
    const lifeOf = (id: string) => islandLife(life.get(id), CALM);
    let liveSpots: (Spot & { v?: FieldIsland['v'] })[] = [];
    // the islands nearest-first for the instance writes (reused every frame) and how many of them keep the ink outline
    // ?skyinkd=D: only the islands nearer than D keep the ink outline (default -1: all of them); ?islecull=0 draws the off-screen islands too
    const INK_D = QP('skyinkd', -1);
    const ISLE_CULL = new URLSearchParams(window.location.search).get('islecull') !== '0';
    const isleFrus = new THREE.Frustum(), islePV = new THREE.Matrix4(), isleSph = new THREE.Sphere();
    const skyOrder: typeof liveSpots = [];
    let inkN = 0, inkPX = 0, inkPZ = 0;
    const byNear = (a: Spot, b: Spot) => Math.hypot(R(a.x) - inkPX, RZ(a.z) - inkPZ) - Math.hypot(R(b.x) - inkPX, RZ(b.z) - inkPZ);
    const R_IN = QP('skyreal', 300), R_OUT = R_IN + 50, R_CARD = 700, CARD_FAR = QP('skycardfar', 420);
    const refresh = (fx: number, fz: number) => {
      const near = field.near(fx, fz, R_CARD);
      live = updateLive(live, near, R_IN, R_OUT, MAX_REAL);
      liveSpots = near.filter((i) => live.has(i.id)).map((i) => ({ id: i.id, identity: i.identity, x: i.x, z: i.z, r: i.r, ph: (i.pri % 628) / 100, v: i.v }));
      if (Math.hypot(fx, fz) < R_OUT) liveSpots.push(homeSpot);
      // rise / sink (owner 12/19: islands popped in): a new one rises from below with brush strokes; one leaving sinks away (kept drawn
      // until it is gone). The first refresh places what is already there (no rising at the start / after a landing); home never rises.
      const now = new Set(liveSpots.map((s) => s.id));
      for (const s of liveSpots) {
        const l = life.get(s.id);
        if (!l) life.set(s.id, { k: firstRefresh || !RISE_FX || s.id === 'home' ? 1 : -LEAD / RISE_SEC, out: 0, leaving: false, sp: s, fx: false });
        else if (l.leaving) (l.k = Math.min(l.k, 1 - Math.max(0, l.out))), (l.leaving = false), (l.sp = s), (l.fx = true);
      }
      for (const [id, l] of life) if (!now.has(id) && !l.leaving) { if (RISE_FX && id !== 'home') (l.leaving = true), (l.out = -LEAD / SINK_S), (l.fx = false); else life.delete(id); }
      firstRefresh = false;
      for (const k of [...specs.keys()]) if (!life.has(k) && k !== 'home') specs.delete(k);
    };
    // the flier: the member lying on the winged Jupiter Bati (the planet-mini rig built into this scene, as in the meadow)
    const player = new THREE.Group();
    scene.add(player);
    let mini: { tick?: (dt: number) => void; dispose: () => void } | null = null;
    void import('@/components/lab/planetmini/scene').then(async ({ createPlanetMini }) => {
      if (gone) return;
      // the plaza's lighter player (offline-reduced Bati, lighter hands; ?playerlod=0 = as built): the same figure, ~8k fewer triangles
      const a = createPlanetMini(document.createElement('canvas'), { member, planet: riderForm(), clip: 'planet', view: 'behind', partner: true, ink: false, nofan: true, speed: 1, embed: true, lite: true });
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
    // the islands' rise / sink strokes: the shared appear / vanish (components/meadow/plazaFx.ts) drawn ISLE_FX_K times larger (the sky is
    // island-sized: friend-sized dabs would be specks): its own capped instanced draw in a scaled group, hidden while idle
    const isleFx = createBrushFx(scene, keep, ISLE_DAB);
    const isleGroup = new THREE.Group();
    isleGroup.scale.setScalar(ISLE_FX_K);
    scene.remove(isleFx.mesh);
    isleGroup.add(isleFx.mesh);
    scene.add(isleGroup);
    const camRight = () => { cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1; return { x: e[0] / l, z: e[2] / l }; };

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
    const slot = new Map<THREE.InstancedMesh, number>(), liveIds = new Set<string>();
    const AX_X = new THREE.Vector3(1, 0, 0), AX_Y = new THREE.Vector3(0, 1, 0);
    // proposal, flag only (?skyrider=tilt): the member reads better from above, but Bati's wings turn edge-on (thin lines), so upright stays
    const RIDER_TILT = new URLSearchParams(window.location.search).get('skyrider') === 'tilt' ? PITCH - THREE.MathUtils.degToRad(QP('skyridertilt', 33)) : 0;
    const bankE = new THREE.Euler();
    let raf = 0, last = performance.now(), fps = 60, frames = 0, fpsT = 0, lastCalls = 0, lastTris = 0, introT = intro ? 0 : 1, flapK = 1, sparkT = 0, cullT = 0, refT = 0;
    renderer.info.autoReset = false;
    const smooth = (k: number) => k * k * (3 - 2 * k);
    /** wrap a coordinate into the PERIOD-wide window round c (endless decoration sets) */
    const PERIOD = 1520;
    const wrap = (v: number, c: number) => c + ((((v - c + PERIOD / 2) % PERIOD) + PERIOD) % PERIOD) - PERIOD / 2;
    refresh(st.x, st.z - 100);
    let warmed = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      // preloaded (hold): once the rider is in and a few frames are drawn, stand still (no stepping, no drawing) until it is shown
      if (holdRef.current && shown && ++warmed > 5) return void (last = performance.now());
      // (the bend uniform is shared with a plaza / island built alongside: ours, each frame)
      BEND.uBend.value = SKY_BEND;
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
      // the camera follow keeps the same lag in distance at the higher speed (like the meadow's follow at 2x)
      focus.lerp(v3.set(st.x, 0, st.z - AHEAD * (0.4 + 0.6 * ki)), 1 - Math.exp(-8 * dt));
      // origin rebasing: keep the drawn coordinates small however far you fly
      if (Math.abs(focus.x - O.x) > 2000 || Math.abs(focus.z - O.z) > 2000) {
        O.x = Math.round(focus.x / 2000) * 2000;
        O.z = Math.round(focus.z / 2000) * 2000;
      }
      // what is live is picked round a point ahead (north) of the view's centre: what you see, not what is behind the camera
      if ((refT -= dt) <= 0) (refT = 0.25), refresh(focus.x, focus.z - 100);
      const fX = R(focus.x), fZ = RZ(focus.z);
      BEND.uFocus.value.set(fX, fZ);
      const fy = flyY - DROP * ki * (1 - kd);
      if (!st.descend) st.look = skyLook() * ki;
      cam.position.set(fX, fy + Math.sin(pitch) * dist, fZ + Math.cos(pitch) * dist);
      cam.lookAt(fX, fy, fZ);
      sky.position.copy(cam.position);
      band.position.copy(cam.position);
      jup.position.copy(cam.position).add(v3.set(-260, 260, -1000));
      jup.lookAt(cam.position);
      const pX = R(st.x), pZ = RZ(st.z);
      const bob = Math.sin(st.t * 1.8) * 0.4;
      player.position.set(pX, flyY + bob + bendY(pX, pZ), pZ);
      // the rider leans toward the camera (about the world's east-west axis) so the member reads at the meadow's own 3/4 angle (33 deg)
      // instead of a top-down blob; eases in with the lift-off rise (?skyrider=tilt; default upright)
      player.quaternion.setFromAxisAngle(AX_X, RIDER_TILT * ki).multiply(tmpQ.setFromAxisAngle(AX_Y, Math.PI - st.face));
      {
        const sp = Math.hypot(st.vx, st.vz) / Math.max(1, st.speed);
        const want = introT < 1 ? 2.4 : 0.9 + Math.min(1, sp) * 1.9;
        flapK += (want - flapK) * Math.min(1, dt * 3);
        mini?.tick?.(dt * flapK);
        // a few tiny silver paint dabs off the wings while gliding fast (no glow)
        if ((sp > 0.6 || introT < 1) && (sparkT -= dt) <= 0) {
          sparkT = 0.18;
          const right = v3.setFromMatrixColumn(cam.matrixWorld, 0);
          fx.sparkle([pX - st.vx * 0.03, flyY + HERO_H * 0.35 + bendY(pX, pZ), pZ - st.vz * 0.03], 2.2, right.x, right.z, 3);
        }
      }
      fx.update(dt, cam, null);
      isleFx.update(dt, cam, null);
      isleFx.mesh.visible = isleFx.live() > 0;
      // the live islands (bobbing a little), their shadows, the cards (minimum screen size, facing the camera)
      // per-frame scratch, reused (audit #9: no new Map / Set every frame)
      for (const m of meshes) slot.set(m, 0);
      let nb = 0;
      // nearest island first, so the ink hulls (island rims, big crowns) can stop at INK_D (?skyinkd=; owner 12/19: the sky under 80k)
      inkPX = pX;
      inkPZ = pZ;
      skyOrder.length = 0;
      // rise / sink progress; the leaving ones are drawn too until they are gone
      for (const [id, l] of life) {
        if (l.leaving) {
          l.out += dt / (CALM ? 0.3 : SINK_S);
          if (l.out >= 1) { life.delete(id); specs.delete(id); continue; }
        } else if (l.k < 1) l.k = Math.min(1, l.k + dt / (CALM ? 0.3 : RISE_SEC));
        // the strokes: once at the start of a rise and once per sink; across the island's width (3 of the shared appear / vanish events)
        if (RISE_FX && !CALM && !l.fx && (l.leaving || l.k < 0.25)) {
          l.fx = true;
          const sp = l.sp, K = ISLE_FX_K, c = camRight();
          for (const o of LIGHT ? [0] : [-0.55, 0, 0.55]) {
            const x = (R(sp.x) + c.x * o * sp.r) / K, z = (RZ(sp.z) + c.z * o * sp.r) / K;
            if (l.leaving) isleFx.vanish(x, (ISLAND_TOP - sp.r * 0.4) / K, z, (sp.r * 0.9 + BIG_H) / K, ISLE_PAL, { rx: c.x, rz: c.z });
            else isleFx.appear(x, (ISLAND_TOP - sp.r * 1.1) / K, z, (sp.r * 1.1 + BIG_H * 1.1) / K, ISLE_PAL, { rx: c.x, rz: c.z });
          }
        }
      }
      for (const sp of liveSpots) skyOrder.push(sp);
      for (const [id, l] of life) if (l.leaving && id !== 'home') skyOrder.push(l.sp);
      skyOrder.sort(byNear);
      inkN = 0;
      // an island wholly off screen is not drawn (no visual change: it was drawn off screen; a generous sphere at its bent place)
      if (ISLE_CULL) (cam.updateMatrixWorld(), isleFrus.setFromProjectionMatrix(islePV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)));
      for (const sp of skyOrder) {
        // the cloud sea: a soft altitude shadow under each island (at sea the water shader paints the shallows instead); drawn even when
        // the island itself is off screen (the shadow lies elsewhere)
        const lf = lifeOf(sp.id);
        if (lf.s <= 0.001) continue;
        if (nb < CAP && !SEA) (blobs.setColorAt(nb, BLOB_COL), blobs.setMatrixAt(nb++, mm.compose(tmpP.set(R(sp.x) + 6, 0.6, RZ(sp.z) + 8), flat, tmpS.set(sp.r * 2.3 * lf.s, sp.r * 2.1 * lf.s, 1))));
        if (ISLE_CULL) {
          isleSph.center.set(R(sp.x), ISLAND_TOP + BIG_H * 0.5, RZ(sp.z));
          const bx = isleSph.center.x - BEND.uFocus.value.x, bz = isleSph.center.z - BEND.uFocus.value.y;
          isleSph.center.y -= BEND.uBend.value * (bx * bx + bz * bz);
          isleSph.radius = sp.r * 1.6 + BIG_H * 2 + 6;
          if (!isleFrus.intersectsSphere(isleSph)) continue;
        }
        if (INK_D <= 0 || Math.hypot(R(sp.x) - pX, RZ(sp.z) - pZ) < INK_D) inkN++;
        const by = CALM ? 0 : Math.sin(st.t * 0.5 + sp.ph) * 0.6;
        for (const it of specOf(sp)) {
          const j2 = slot.get(it.mesh)!;
          if (j2 >= it.mesh.instanceMatrix.count) continue;
          slot.set(it.mesh, j2 + 1);
          it.base.decompose(tmpP, tmpQ, tmpS);
          // (the water-level rim never bobs: it stays on the sea while the islet breathes; it grows with the islet but never sinks)
          const rim = it.mesh === foamMesh || it.mesh === shallowMesh;
          if (lf.s !== 1 || lf.dy !== 0) {
            tmpP.set(sp.x + (tmpP.x - sp.x) * lf.s, rim ? tmpP.y : ISLAND_TOP + (tmpP.y - ISLAND_TOP) * lf.s - lf.dy, sp.z + (tmpP.z - sp.z) * lf.s);
            tmpS.multiplyScalar(lf.s);
          }
          tmpP.set(R(tmpP.x), tmpP.y + (rim ? 0 : by), RZ(tmpP.z));
          it.mesh.setMatrixAt(j2, mm.compose(tmpP, tmpQ, tmpS));
          if (it.colour) it.mesh.setColorAt(j2, it.colour);
        }
      }
      // island cloud cards: a ring hugging the rim, a little below the lip, facing the camera
      let ni = 0;
      if (ISLE_CLOUD)
        for (const sp of liveSpots) {
          const lc = lifeOf(sp.id), by = (CALM ? 0 : Math.sin(st.t * 0.5 + sp.ph) * 0.6) - lc.dy;
          if (lc.s <= 0.001) continue;
          for (let k = 0; k < 7 && ni < iclN; k++) {
            // under the lip, round the rocky cone (client: the cards over the rim veiled the island's top): the island floats on them
            const a = (k / 7) * Math.PI * 2 + sp.ph, rr = sp.r * (0.95 + 0.12 * Math.sin(k * 2.3));
            const sz = sp.r * (1.25 + 0.3 * Math.sin(k * 1.7 + sp.ph)) * lc.s;
            iclMesh.setMatrixAt(ni++, mm.compose(tmpP.set(R(sp.x) + Math.cos(a) * rr, ISLAND_TOP - sp.r * 0.85 + by - (k % 2) * sp.r * 0.2, RZ(sp.z) + Math.sin(a) * rr * 0.9), cam.quaternion, tmpS.set(sz, sz, 1)));
          }
        }
      iclMesh.count = ni;
      if (seaM) {
        seaM.uTime.value = st.t;
        for (let k = 0; k < SEA_ISLES; k++) {
          const sp = liveSpots[k];
          seaM.isl.value[k].set(sp ? R(sp.x) : 0, sp ? RZ(sp.z) : 0, sp ? sp.r * 1.02 * Math.max(0.01, lifeOf(sp.id).s) : 1, sp ? 1 : 0);
        }
      }
      // the sails: one per live island with an identity, on its mast (same place and scale), its word's atlas cell
      if (sails) {
        let ns = 0;
        for (const sp of liveSpots) {
          if (!sp.identity) continue;
          const ls = lifeOf(sp.id), by = (CALM ? 0 : Math.sin(st.t * 0.5 + sp.ph) * 0.6) - ls.dy;
          sails.mesh.setMatrixAt(ns, mm.compose(tmpP.set(R(sp.x) + sp.r * 0.36 * ls.s, ISLAND_TOP + by, RZ(sp.z) + sp.r * 0.1 * ls.s), tmpQ.identity(), tmpS.set(MAST_K * ls.s, MAST_K * ls.s, MAST_K * ls.s)));
          sails.aCell.setX(ns++, CELL.get(sp.identity) ?? 0);
        }
        sails.mesh.count = ns;
        sails.mesh.instanceMatrix.needsUpdate = true;
        sails.aCell.needsUpdate = true;
      }
      iclMesh.instanceMatrix.needsUpdate = true;
      // each island has one rim and one big crown: the first inkN (the near ones) keep their outline
      for (const [src, h] of hulls) h.count = Math.min(slot.get(src) ?? src.count, inkN);
      for (const m of meshes) {
        m.count = slot.get(m)!;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
      // the flier's shadow (owner 12/19: it slid to an odd place on the way down): straight below the hero, on what is really there
      {
        // (one of the blobs: it fades by shrinking away as the flier rises)
        const sh = heroShadowAt(st.x, st.z, flyY, liveSpots, SEA ? SEA_Y + 0.3 : CLOUD_Y);
        if (sh.k > 0.02) {
          const z = sh.size * Math.sqrt(sh.k);
          blobs.setColorAt(nb, HERO_SH_COL);
          blobs.setMatrixAt(nb++, mm.compose(tmpP.set(pX, sh.y, pZ), flat, tmpS.set(z, z * 0.8, 1)));
        }
      }
      blobs.count = nb;
      blobs.instanceMatrix.needsUpdate = true;
      if (blobs.instanceColor) blobs.instanceColor.needsUpdate = true;
      // the fans: lend a slot of the right kind to each live island (kept while it stays live), the rest hidden
      {
        liveIds.clear();
        for (const sp of liveSpots) liveIds.add(sp.id);
        for (const [id, l] of life) if (l.leaving) liveIds.add(id);
        for (const sl of slots) if (sl.island && !liveIds.has(sl.island)) (sl.island = null), (sl.t.hidden = true);
        for (const sp of [...liveSpots, ...[...life.values()].filter((l) => l.leaving).map((l) => l.sp)]) {
          if (!sp.identity) continue;
          let sl = slots.find((q) => q.island === sp.id);
          if (!sl) {
            sl = slots.find((q) => !q.island && q.identity === sp.identity);
            if (!sl) continue;
            sl.island = sp.id;
          }
          // the descent: the fans give way as the camera comes down (they would fill the screen)
          sl.t.hidden = kd > 0.6 || ki < 0.7;
          sl.t.x = R(sp.x);
          sl.t.z = RZ(sp.z);
          const lu = lifeOf(sp.id);
          sl.t.y = ISLAND_TOP + (CALM ? 0 : Math.sin(st.t * 0.5 + sp.ph) * 0.6) - lu.dy;
          sl.t.scale = FAN_SCALE * lu.s;
          sl.t.h = BIG_H * lu.s;
          if (lu.s < 0.05) sl.t.hidden = true;
        }
        fans?.update(cam.position.x, cam.position.z, dt, cam.position.y, cam);
      }
      // the sea follows in whole tiles; wind: the mid-air clouds drift east, the low banks slowly west (parallax as you fly), all wrapped
      sea.position.set(R(Math.round(focus.x / SEA_TILE) * SEA_TILE), SEA_Y, RZ(Math.round(focus.z / SEA_TILE) * SEA_TILE));
      mids.forEach((c, i) => midMesh.setMatrixAt(i, mm.compose(tmpP.set(R(c.fixed ? c.x : wrap(c.x + st.t * 2.2, focus.x)), c.y, RZ(c.fixed ? c.z : wrap(c.z, focus.z))), midQ, tmpS.set(c.s, c.s, 1))));
      midMesh.instanceMatrix.needsUpdate = true;
      banks.forEach((c, i) => bankMesh.setMatrixAt(i, mm.compose(tmpP.set(R(wrap(c.x - st.t * 1.1, focus.x)), c.y, RZ(wrap(c.z, focus.z))), tmpQ.setFromEuler(bankE.set(-Math.PI / 2, 0, c.rot)), tmpS.set(c.s, c.s, 1))));
      bankMesh.instanceMatrix.needsUpdate = true;
      fliers.forEach((f, i) => {
        const a = st.t * f.w + f.ph, flap = CALM ? 0.8 : 0.35 + 0.65 * Math.abs(Math.sin(st.t * 9 + f.ph));
        tmpP.set(R(wrap(f.cx, focus.x) + Math.cos(a) * f.R), f.y + Math.sin(st.t * 0.8 + f.ph) * 2, RZ(wrap(f.cz, focus.z) + Math.sin(a) * f.R));
        flyMesh.setMatrixAt(i, mm.compose(tmpP, cam.quaternion, tmpS.set(f.s * flap, f.s * 0.8, 1)));
      });
      flyMesh.instanceMatrix.needsUpdate = true;
      if ((cullT -= dt) <= 0) {
        cullT = 0.2;
        let n = 0;
        for (const c of clumps) {
          const x = wrap(c.x, focus.x), z = wrap(c.z, focus.z);
          if (Math.hypot(x - focus.x, z - focus.z) < 300) clumpMesh.setMatrixAt(n++, mm.compose(tmpP.set(R(x), c.y, RZ(z)), tmpQ.setFromEuler(bankE.set(0, c.rot, 0)), tmpS.set(c.s, c.s * 0.55, c.s)));
        }
        clumpMesh.count = n;
        clumpMesh.instanceMatrix.needsUpdate = true;
      }
      renderer.info.reset();
      renderer.render(scene, cam);
      lastCalls = renderer.info.render.calls;
      lastTris = renderer.info.render.triangles;
    };
    loop();

    /** a world point (flat coordinates) on the screen (CSS px), and whether it is in front of the camera */
    const proj = (x: number, y: number, z: number) => {
      const rx = R(x), rz = RZ(z);
      v3.set(rx, y + bendY(rx, rz), rz).project(cam);
      const r = renderer.domElement.getBoundingClientRect();
      const front = v3.z < 1;
      return { x: r.left + ((v3.x + 1) / 2) * r.width, y: r.top + ((1 - v3.y) / 2) * r.height, front };
    };
    onView({
      pick(x, y) {
        let best: string | null = null, bd = 1e9;
        for (const p of liveSpots) {
          const c = proj(p.x, ISLAND_TOP + BIG_H * 0.5, p.z);
          const e = proj(p.x + p.r, ISLAND_TOP, p.z);
          const rad = Math.max(56, Math.abs(e.x - proj(p.x, ISLAND_TOP, p.z).x) * 1.35);
          const d = Math.hypot(c.x - x, c.y - y);
          if (c.front && d < rad && d < bd) (bd = d), (best = p.id);
        }
        return best;
      },
      anchor() {
        const p = proj(st.x, player.position.y - bendY(R(st.x), RZ(st.z)) + 1, st.z);
        return { x: p.x, y: p.y };
      },
      project: (x, y, z) => proj(x, y, z),
      stats: () => ({ calls: lastCalls, tris: lastTris, fps, dpr: DPRS[dprI], live: live.size }),
    });
    const dropHandle = setHandle('__sky', {
      st, renderer, scene, cam, field, life, isleFx,
      /** the rider is in and the canvas faded in (the scene wipe waits for it) */
      get ready() {
        return shown;
      },
    }, { renderer: { info: { render: { get frame() { return renderer.info.render.frame; } } } }, get ready() { return shown; } });

    return () => {
      dropHandle();
      gone = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(showT);
      window.removeEventListener('resize', resize);
      mini?.dispose();
      for (const d of disposables) d.dispose();
      disposeToonRamp();
      renderer.dispose();
      renderer.domElement.remove();
      // dropping the context blocks for a while (~0.6 s measured): after the next scene's first build task, not inside it (audit #4)
      window.setTimeout(() => renderer.forceContextLoss(), 400);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);
  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />;
}
