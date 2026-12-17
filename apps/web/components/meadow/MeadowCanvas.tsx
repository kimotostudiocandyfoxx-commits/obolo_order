'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CATEGORIES } from '@/lib/trip3d/categoryTrees';
import { CZ, HOVER_Y, bushSpots, distToPath, edgeR, polar, gate, pathPoints, rng, stepMeadow, steps, type MeadowInput, type MeadowState } from '@/lib/meadow/world';
import { BEND, PAL, bend, bendY, blobTex, bushGeo, cliffGeo, cloudGeo, cloudTex, crownGeo, flowerTex, grassTex, groundGeo, jupiterTex, leafy, pathGeo, pathTex, toon, trunkGeo, tuftTex } from './look';

/**
 * The meadow's 3D view (lab ?world=meadow; design/spec/meadow-look.md). Plain three.js, one WebGL context, no post pass: soft toon
 * materials, the globe bend, instanced pieces. The camera never turns; it follows the player from behind-above (south).
 */
export type MeadowView = {
  /** screen point → friend id / tree uid / null */
  pick: (x: number, y: number) => { kind: 'friend'; id: number } | { kind: 'tree'; uid: number } | { kind: 'home' } | null;
  anchor: () => { x: number; y: number };
  stats: () => { calls: number; tris: number; fps: number };
};

const QP0 = (k: string, d: number) => Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : '') || d;
const PITCH = THREE.MathUtils.degToRad(Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('pitch') : '') || 33);
const DIST = Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('dist') : '') || 30;
const FOV = QP0('fov', 38);
const HOME_YAW = Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('homeyaw') : '') || -Math.PI / 2;
const QS = (k: string, d: string) => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : null) ?? d;
const QP = (k: string, d: number) => Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : '') || d;
const AHEAD = QP('ahead', 4.5);
const DEBUG_BAKE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('bakedebug');
/** the hero's height in world units (1/6-1/8 of the screen at the default framing) */
const HERO_H = 2.9;
/** soft crown colours per category (pink blossom, gold, mint, lavender, peach, sky, lemon, coral, lilac, teal, rose, apple) */
export const CROWNS = ['#f79fbd', '#f6b14a', '#79d6b4', '#b9a4f4', '#f7b57c', '#8cc4f4', '#f2d45a', '#f5907c', '#e0a2f2', '#6fcf9a', '#f39ab4', '#9fd456'];

/** meshopt-quantised attributes (normalised ints) clamp once transformed: copy them to plain floats first */
export function floatGeo(src: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const at = src.attributes[k] as THREE.BufferAttribute | undefined;
    if (!at) continue;
    const f = new Float32Array(at.count * at.itemSize);
    for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(f, at.itemSize));
  }
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

export function MeadowCanvas({ st, inp, selfMini, onView, member, paused = false }: { st: MeadowState; inp: React.MutableRefObject<MeadowInput>; selfMini: number; member: string; paused?: boolean; onView: (v: MeadowView) => void }) {
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PAL.skyMid);
    scene.fog = new THREE.Fog(new THREE.Color('#e9d9e8'), 70, 190);
    const cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 900);
    const topEl = PITCH - THREE.MathUtils.degToRad(FOV / 2);
    const dirAt = (az: number, el: number, d: number) => new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(d);
    // the globe's horizon as seen from this camera: the shallowest ray that still touches the bent ground
    const kB = QP('bend', 0.011), hC = Math.sin(PITCH) * DIST, bC = Math.cos(PITCH) * DIST;
    let elH = Math.PI / 2;
    for (let u = 0; u < 200; u += 0.5) elH = Math.min(elH, Math.atan((hC + kB * u * u) / (bC + u)));
    const disposables: { dispose(): void }[] = [];
    let gone = false;
    const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

    // light: warm key from upper left-front, a lavender-sky / green-ground fill (the toon ramp does the steps)
    scene.add(new THREE.HemisphereLight(new THREE.Color('#f2f0ff'), new THREE.Color('#b8d070'), 1.15));
    const sun = new THREE.DirectionalLight(new THREE.Color('#fff2cc'), 2.1);
    sun.position.set(-0.75, 1, 0.55);
    scene.add(sun);

    // sky dome (not bent): blue top, lavender middle, peach horizon
    const sky = new THREE.Mesh(
      keep(new THREE.SphereGeometry(600, 24, 12)),
      keep(new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { a: { value: new THREE.Color(PAL.skyTop) }, b: { value: new THREE.Color(PAL.skyMid) }, c: { value: new THREE.Color(PAL.skyLow) }, top: { value: -Math.sin(elH) } },
        vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 a; uniform vec3 b; uniform vec3 c; uniform float top; varying vec3 vp; void main(){ float h = vp.y - top; vec3 col = mix(c, b, smoothstep(0.0, 0.13, h)); col = mix(col, a, smoothstep(0.16, 0.34, h)); gl_FragColor = vec4(col, 1.0);\n#include <colorspace_fragment>\n}',
      })),
    );
    sky.renderOrder = -10;
    scene.add(sky);
    const jup = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: keep(jupiterTex()), transparent: true, fog: false, depthWrite: false })));
    jup.scale.setScalar(26);
    jup.renderOrder = -7;
    scene.add(jup);

    // the cloud band on the horizon (sky layer: follows the camera, drawn behind the world, never bent)
    const band = new THREE.Group();
    {
      const r = rng(23);
      const bm = keep(new THREE.MeshBasicMaterial({ map: null as unknown as THREE.Texture, transparent: true, depthWrite: false, fog: false }));
      const bandTex = keep(cloudTex());
      bm.map = bandTex;
      for (let i = 0; i < 30; i++) {
        const az = -0.5 + (i / 29) * 1.0 + (r() - 0.5) * 0.05;
        const el = elH - THREE.MathUtils.degToRad(QP('bandel', 2.2) + r() * 1.4);
        const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 0.625)), bm);
        m.position.copy(dirAt(az, el, 380));
        m.scale.setScalar(26 + r() * 18);
        m.lookAt(0, 0, 0);
        m.renderOrder = -8;
        band.add(m);
      }
    }
    scene.add(band);
    // the cloud sea: a soft disc far below + puffs round the island
    const sea = new THREE.Mesh(keep(new THREE.CircleGeometry(420, 48).translate(0, -CZ, 0)), keep(bend(new THREE.MeshBasicMaterial({ color: new THREE.Color('#efeaf6') }), 'b')));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -9;
    scene.add(sea);
    const cTex = keep(cloudTex());
    const puffs: { x: number; y: number; z: number; s: number }[] = [];
    {
      const r = rng(11);
      for (let i = 0; i < 70; i++) {
        const a = r() * Math.PI * 2;
        const [x, z] = polar(a, edgeR(a) + 4 + r() * (i < 40 ? 22 : 80));
        puffs.push({ x, y: -7.5 + r() * 3.5, z, s: 9 + r() * 12 });
      }
    }
    const puffMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.625)), keep(bend(new THREE.MeshBasicMaterial({ map: cTex, transparent: true, alphaTest: 0.3, depthWrite: true }), 'p')), puffs.length);
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PITCH * 0.5, 0, 0));
      puffs.forEach((p, i) => puffMesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.s, p.s, 1))));
      puffMesh.frustumCulled = false;
    }
    scene.add(puffMesh);
    // round 3D cloud clusters hugging the cliff foot all round (the sea of clouds the meadow floats in)
    {
      const r = rng(31);
      const n = 26;
      const cm = new THREE.InstancedMesh(keep(cloudGeo(5)), keep(toon({ vertexColors: true, color: 0xffffff, emissive: new THREE.Color('#7e7a9e'), emissiveIntensity: 0.55 }, 'cl')), n);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.1;
        const [x, z] = polar(a, edgeR(a) + 2.6 + r() * 2.5);
        const sc = 3.4 + r() * 2.6;
        cm.setMatrixAt(i, m.compose(new THREE.Vector3(x, -3.9 + r() * 1.6, z), q.setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(sc, sc * 0.8, sc)));
      }
      cm.frustumCulled = false;
      scene.add(cm);
    }

    // the island: grass top, path, lip and layered cliff
    const gTex = keep(grassTex());
    const ground = new THREE.Mesh(keep(groundGeo()), keep(toon({ vertexColors: true, map: gTex }, 'g')));
    ground.frustumCulled = false;
    scene.add(ground);
    const pTex = keep(pathTex());
    const path = new THREE.Mesh(keep(pathGeo(pathPoints(), 3.2)), keep(toon({ map: pTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }, 'pa')));
    path.frustumCulled = false;
    scene.add(path);
    const cliff = new THREE.Mesh(keep(cliffGeo()), keep(toon({ vertexColors: true }, 'c')));
    cliff.frustumCulled = false;
    scene.add(cliff);

    // flat round stepping stones on the path near My Tree's door
    {
      const pts: [number, number, number][] = [[0.4, 6.4, 0.75], [1.6, 7.6, 0.6], [3.2, 8.3, 0.7]];
      const sm = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(1, 1.05, 0.18, 12)), keep(toon({ color: new THREE.Color('#e2dccb') }, 'ss')), pts.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      pts.forEach(([x, z, r], i) => sm.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0.07, z), q, new THREE.Vector3(r, 1, r * 0.85))));
      sm.frustumCulled = false;
      scene.add(sm);
    }
    // the gate and the stepping clouds out
    const g = gate();
    const wood = keep(toon({ color: new THREE.Color('#c98b55') }, 'w'));
    const gateGrp = new THREE.Group();
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.22, 0.26, 3.4, 8)), wood);
      post.position.set(s * 1.7, 1.7, 0);
      gateGrp.add(post);
    }
    const arch = new THREE.Mesh(keep(new THREE.TorusGeometry(1.7, 0.2, 6, 16, Math.PI)), wood);
    arch.position.y = 3.3;
    gateGrp.add(arch);
    gateGrp.position.set(g.x, 0, g.z);
    gateGrp.rotation.y = -g.a + Math.PI / 2;
    scene.add(gateGrp);
    const stepMat = keep(toon({ color: new THREE.Color('#f7f3ff') }, 's'));
    for (const s of steps()) {
      const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(s.r, s.r * 0.8, 0.5, 14)), stepMat);
      m.position.set(s.x, -0.35, s.z);
      scene.add(m);
    }

    // trees: instanced trunks and crowns (per-instance crown colour); My Tree bigger with a door
    const trees = st.trees;
    const trunkMesh = new THREE.InstancedMesh(keep(trunkGeo()), keep(toon({ color: new THREE.Color('#bd7837') }, 't')), trees.length);
    const crownGeos = [keep(crownGeo(3)), keep(crownGeo(8)), keep(crownGeo(21))];
    const crownMat = keep(leafy(toon({ color: 0xffffff, vertexColors: true }, 'cr'), 9, 'cr'));
    const crownMeshes = crownGeos.map((cg) => new THREE.InstancedMesh(cg, crownMat, trees.length));
    const crownCount = [0, 0, 0];
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
      trees.forEach((t, i) => {
        if (t.kind === 'home' ? !new URLSearchParams(window.location.search).has('prochome') : t.kind !== 'plain' && new URLSearchParams(window.location.search).get('cattrees') === 'glb') return;
        const H = t.h;
        q.setFromEuler(new THREE.Euler(0, (t.uid * 1.7) % 6.28, 0));
        trunkMesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(H * 1.25, H, H * 1.25)));
        const k = t.uid % 3;
        const ci = crownCount[k]++;
        crownMeshes[k].setMatrixAt(ci, m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(H * 1.15, H, H * 1.15)));
        if (t.kind === 'cat') c.set(['#f79fbd', '#f6b14a', '#f8a6c2', '#79d6b4'][trees.filter((x) => x.kind === 'cat').indexOf(t) % 4]);
        else if (t.cat >= 0) c.set(CROWNS[t.cat % CROWNS.length]);
        else c.set(t.kind === 'home' ? '#62b85a' : t.uid % 2 ? PAL.crown : '#6dbd5c');
        crownMeshes[k].setColorAt(ci, c);
      });
      crownMeshes.forEach((cm, k) => { cm.count = crownCount[k]; cm.frustumCulled = false; if (cm.instanceColor) cm.instanceColor.needsUpdate = true; scene.add(cm); });
      trunkMesh.frustumCulled = false;
      scene.add(trunkMesh);
    }
    // our 3D gouache trees (GLB): My Tree (tree-mytree-g3d: door, steps) and the felt / nihonga trees for the pushed ring and the
    // category trees (simplified at load), toon-lit with their painted texture; the leaf colour is re-tinted per tree (bark kept)
    const gl = new GLTFLoader();
    gl.setMeshoptDecoder(MeshoptDecoder);
    const USE_GLB = !new URLSearchParams(window.location.search).has('prochome');
    // the felt / nihonga trees break up when simplified to a phone budget: the category trees stay the round toon trees unless ?cattrees=glb
    const CAT_GLB = new URLSearchParams(window.location.search).get('cattrees') === 'glb';
    const loadGlb = (url: string) =>
      new Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null>((ok) =>
        gl.load(url, (gq) => {
          let mesh: THREE.Mesh | null = null;
          gq.scene.updateMatrixWorld(true);
          gq.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
          if (!mesh) return ok(null);
          const m0 = mesh as THREE.Mesh;
          const geo = floatGeo(m0.geometry);
          geo.applyMatrix4(m0.matrixWorld);
          geo.computeBoundingBox();
          const bb = geo.boundingBox!;
          const h = bb.max.y - bb.min.y;
          geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
          geo.scale(1 / h, 1 / h, 1 / h);
          const map = (m0.material as THREE.MeshStandardMaterial).map ?? null;
          if (map) map.colorSpace = THREE.SRGBColorSpace;
          ok({ geo, map });
        }, undefined, () => ok(null)),
      );
    const leafMat = (map: THREE.Texture | null, key: string) => {
      const m = toon({ map }, key);
      const inner = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        sh.vertexShader = 'attribute vec3 aCrown;\nvarying vec3 vCrown;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrown = aCrown;');
        sh.fragmentShader = 'varying vec3 vCrown;\n' + sh.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  { vec3 c0 = diffuseColor.rgb;
    float leaf = smoothstep(0.6, 0.8, c0.g / max(c0.r, 0.02));
    float lum = dot(c0, vec3(0.3, 0.55, 0.15));
    vec3 tinted = mix(vCrown * 0.62, vCrown * 1.12 + vec3(0.08, 0.07, -0.04), smoothstep(0.18, 0.62, lum));
    diffuseColor.rgb = mix(c0 * vec3(1.0, 0.93, 0.86), tinted, leaf); }`,
        );
        inner?.call(m, sh, r);
      };
      return m;
    };
    const glbTrees: { kind: 'home' | 'a' | 'b'; url: string; list: typeof trees; tris: number }[] = [
      { kind: 'home', url: '/lab/planet-mini/tree-mytree-g3d.glb', list: trees.filter((t) => t.kind === 'home'), tris: 0 },
      { kind: 'a', url: '/lab/planet-mini/tree-felt-3d.glb', list: CAT_GLB ? trees.filter((t) => (t.kind === 'ring' || t.kind === 'cat') && t.uid % 2 === 0) : [], tris: QP('cattris', 1400) },
      { kind: 'b', url: '/lab/planet-mini/tree-nihonga-3d.glb', list: CAT_GLB ? trees.filter((t) => (t.kind === 'ring' || t.kind === 'cat') && t.uid % 2 === 1) : [], tris: QP('cattris', 1400) },
    ];
    if (USE_GLB)
      void (async () => {
        const { SimplifyModifier } = await import('three/examples/jsm/modifiers/SimplifyModifier.js');
        for (const T of glbTrees) {
          if (!T.list.length) continue;
          const got = await loadGlb(T.url);
          if (!got || gone) return;
          let geo = got.geo;
          if (T.tris) {
            const tri = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
            const merged = mergeVertices(geo, 1e-4);
            const remove = Math.max(0, Math.round(merged.attributes.position.count * (1 - T.tris / tri)));
            geo = new SimplifyModifier().modify(merged, remove);
          }
          keep(geo);
          const im = new THREE.InstancedMesh(geo, keep(leafMat(got.map, 'leaf' + T.kind)), T.list.length);
          const crown = new Float32Array(T.list.length * 3);
          const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
          T.list.forEach((t, i) => {
            const H = t.h * (T.kind === 'home' ? 1 : 1.25);
            q.setFromEuler(new THREE.Euler(0, T.kind === 'home' ? HOME_YAW : (t.uid * 2.3) % 6.28, 0));
            im.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(H, H, H)));
            c.set(t.kind === 'home' ? QS('homecol', '#74c75a') : CROWNS[t.cat % CROWNS.length]);
            crown.set([c.r, c.g, c.b], i * 3);
          });
          geo.setAttribute('aCrown', new THREE.InstancedBufferAttribute(crown, 3));
          im.frustumCulled = false;
          scene.add(im);
        }
      })();
    // procedural My Tree's door and steps (only with ?prochome)
    if (!USE_GLB) {
      const door = new THREE.Mesh(keep(new THREE.CircleGeometry(1.1, 16)), keep(toon({ color: new THREE.Color('#a8673c') }, 'd')));
      door.scale.set(1, 1.35, 1);
      door.position.set(0, 1.25, 1.2);
      scene.add(door);
      const stepM = keep(toon({ color: new THREE.Color('#e6ddc8') }, 'st'));
      [[1.5, 0.25, 2.35], [1.15, 0.5, 1.95]].forEach(([r, y, z]) => {
        const s = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r, 0.25, 14, 1, false, 0, Math.PI)), stepM);
        s.rotation.y = -Math.PI / 2;
        s.position.set(0, y - 0.12, z - 0.4);
        scene.add(s);
      });
    }

    // bushes, tufts, flowers
    const bushes = bushSpots(trees);
    const bushMesh = new THREE.InstancedMesh(keep(bushGeo()), keep(leafy(toon({ color: new THREE.Color('#62c44e'), vertexColors: true }, 'bu'), 7, 'bu')), bushes.length);
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      bushes.forEach((b, i) => bushMesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, 0, b.z), q.setFromEuler(new THREE.Euler(0, i, 0)), new THREE.Vector3(1.7 * b.s, 1.5 * b.s, 1.7 * b.s))));
      bushMesh.frustumCulled = false;
      scene.add(bushMesh);
    }
    const scatter = (n: number, seed: number, clusters: number, spread = 6) => {
      const r = rng(seed);
      const out: { x: number; z: number; s: number; k: number }[] = [];
      const centres: [number, number][] = [];
      for (let i = 0; i < clusters; i++) {
        const a = r() * Math.PI * 2;
        centres.push(polar(a, Math.sqrt(r()) * (edgeR(a) - 3)));
      }
      for (let i = 0; out.length < n && i < n * 20; i++) {
        const [cx, cz] = centres[i % clusters];
        const ra = r() * Math.PI * 2, rd = Math.sqrt(r()) * spread * 0.5;
        const x = cx + Math.cos(ra) * rd, z = cz + Math.sin(ra) * rd;
        if (Math.hypot(x, z - CZ) > edgeR(Math.atan2(z - CZ, x)) - 1.5 || distToPath(x, z) < 2 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < (t.kind === 'home' ? 5 : 1.6))) continue;
        out.push({ x, z, s: 0.7 + r() * 0.6, k: r() });
      }
      return out;
    };
    const tufts = scatter(60, 41, 26, 4);
    const tuftMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(tuftTex()), alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color('#f4fbe8') }), 'tu')), tufts.length);
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PITCH * 0.45, 0, 0));
      tufts.forEach((t, i) => tuftMesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(t.s * 1.1, t.s * 0.9, 1))));
      tuftMesh.frustumCulled = false;
      scene.add(tuftMesh);
    }
    const flowers = scatter(170, 77, 20, 3.6);
    const flowerMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.55, 0.55)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(flowerTex()), alphaTest: 0.5, side: THREE.DoubleSide }), 'fl')), flowers.length);
    {
      const m = new THREE.Matrix4(), c = new THREE.Color();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PITCH * 0.75, 0, 0));
      const tints = ['#ffffff', '#ffffff', '#ffe27a', '#ffb3c8'];
      flowers.forEach((f, i) => {
        flowerMesh.setMatrixAt(i, m.compose(new THREE.Vector3(f.x, 0.3 * f.s, f.z), q, new THREE.Vector3(f.s, f.s, f.s)));
        flowerMesh.setColorAt(i, c.set(tints[(i % 20) % 4 === 3 && f.k < 0.3 ? 0 : (i % 20) % 4]));
      });
      flowerMesh.frustumCulled = false;
      scene.add(flowerMesh);
    }

    // blob shadows (trees, bushes, the player, friends): one instanced draw, rewritten for the movers each frame
    const nStatic = trees.length + bushes.length;
    const blobMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(blobTex()), color: new THREE.Color('#2d6a2a'), transparent: true, opacity: 0.42, depthWrite: false }), 'bl')), nStatic + 1 + 60);
    blobMesh.frustumCulled = false;
    blobMesh.renderOrder = 1;
    const bm = new THREE.Matrix4(), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const setBlob = (i: number, x: number, z: number, r: number) => blobMesh.setMatrixAt(i, bm.compose(new THREE.Vector3(x, 0.06, z), flat, new THREE.Vector3(r * 2, r * 2, 1)));
    trees.forEach((t, i) => setBlob(i, t.x + 0.3, t.z + 0.3, t.kind === 'home' ? 7 : t.h * 0.55));
    bushes.forEach((b, i) => setBlob(trees.length + i, b.x, b.z, 1.4 * b.s));
    scene.add(blobMesh);

    // friends: other members on their winged Bati, baked ONCE from the same 3D rig into small textures (front 3/4 view, the scene's light);
    // the painted card stands in until its bake is done. No per-frame upload: the bake is a render-to-texture at load.
    const loader = new THREE.TextureLoader();
    const fGeo = keep(new THREE.PlaneGeometry(1, 1));
    const fMats: THREE.MeshBasicMaterial[] = [];
    for (let w = 1; w <= 8; w++) {
      const t = keep(loader.load(`/ac/sample/jupiter/p${w}.webp`));
      t.colorSpace = THREE.SRGBColorSpace;
      fMats[w] = keep(bend(new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide, visible: false }), 'f'));
    }
    const friendObjs = new Map<number, THREE.Mesh>();
    const FRIEND_MEMBERS = ['p1', 'p7', 's03p', 's06', 's13', 'hijab', 'p1', 'p7', 's06'];
    const bakeScene = new THREE.Scene();
    bakeScene.add(new THREE.HemisphereLight(new THREE.Color('#dfe3ff'), new THREE.Color('#bfe0a0'), 1.55));
    const bakeSun = new THREE.DirectionalLight(new THREE.Color('#fff1dc'), 1.65);
    bakeSun.position.set(-0.55, 1, 0.65);
    bakeScene.add(bakeSun);
    const bakeCam = new THREE.PerspectiveCamera(22, 1, 0.1, 50);
    async function bakeFriends(createPlanetMini: typeof import('@/components/lab/planetmini/scene').createPlanetMini) {
      const done = new Map<string, THREE.Texture>();
      for (let w = 1; w <= 8 && !gone; w++) {
        const id = FRIEND_MEMBERS[w];
        let tex = done.get(id);
        if (!tex) {
          const a = createPlanetMini(document.createElement('canvas'), { member: id, planet: 'jupiter', clip: 'planet', view: 'behind', partner: true, ink: false, nofan: true, speed: 1, embed: true, t: 0.7 });
          await a.ready;
          if (gone) return a.dispose();
          a.tick?.(0);
          const root = a.root?.();
          if (!root) continue;
          bakeScene.add(root);
          root.updateMatrixWorld(true);
          const bb = new THREE.Box3().setFromObject(root);
          const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
          const r = Math.max(sz.x, sz.y) * 0.52;
          const d = r / Math.tan(THREE.MathUtils.degToRad(11));
          // seen from in front, a little above (as the trip camera sees a friend facing it)
          bakeCam.position.set(c.x + d * 0.55, c.y + d * 0.3, c.z + d * 0.78);
          bakeCam.lookAt(c);
          const rt = keep(new THREE.WebGLRenderTarget(256, 256, { samples: 4, colorSpace: THREE.SRGBColorSpace }));
          renderer.setRenderTarget(rt);
          renderer.setClearColor(0x000000, 0);
          renderer.clear();
          renderer.render(bakeScene, bakeCam);
          renderer.setRenderTarget(null);
          bakeScene.remove(root);
          a.dispose();
          if (DEBUG_BAKE) {
            const px = new Uint8Array(256 * 256 * 4);
            renderer.readRenderTargetPixels(rt, 0, 0, 256, 256, px);
            ((window as unknown as { __bakes?: Uint8Array[] }).__bakes ??= []).push(px);
          }
          tex = rt.texture;
          done.set(id, tex);
        }
        const m = fMats[w];
        m.map = tex;
        m.alphaTest = 0.5;
        m.needsUpdate = true;
        m.visible = true;
      }
    }

    // the player: the member lying on the winged Jupiter Bati (the planet-mini rig built into this scene, no second context)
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
        // fit the figure (member + Bati + wings) to a readable height, feet of the Bati at the hover point
        root.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(root);
        const h = Math.max(0.01, bb.max.y - bb.min.y);
        root.scale.setScalar(HERO_H / h);
        root.position.y = (-bb.min.y * HERO_H) / h;
        // no ink hulls in this look (the meadow has no outlines; also halves the hero's triangles)
        root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).side === THREE.BackSide) m.visible = false; });
        player.add(root);
      }
      mini = a;
      await bakeFriends(createPlanetMini);
    });

    // ---- frame loop ----
    const focus = new THREE.Vector3();
        const JUP_DIR = dirAt(-QP('jupaz', 0.085), topEl + THREE.MathUtils.degToRad(QP('jupel', 3.6)), 420);
    BEND.uBend.value = QP('bend', 0.011);
    let raf = 0, last = performance.now(), fps = 60, frames = 0, fpsT = 0;
    const v3 = new THREE.Vector3();
    const camLook = new THREE.Vector3();
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (pausedRef.current) return void (last = performance.now());
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      frames++;
      fpsT += dt;
      if (fpsT > 0.5) (fps = frames / fpsT), (frames = 0), (fpsT = 0);
      stepMeadow(st, inp.current, dt);
      // camera: behind (south of) the player, eased; the figure sits a little below the middle
      focus.lerp(v3.set(st.x, 0, st.z - AHEAD), 1 - Math.exp(-6 * dt));
      if (focus.lengthSq() === 0 && st.t < 0.1) focus.set(st.x, 0, st.z - AHEAD);
      BEND.uFocus.value.set(focus.x, focus.z);
      cam.position.set(focus.x, Math.sin(PITCH) * DIST, focus.z + Math.cos(PITCH) * DIST);
      camLook.copy(focus);
      cam.lookAt(camLook);
      sky.position.copy(cam.position);
      jup.position.copy(cam.position).add(JUP_DIR);
      jup.lookAt(cam.position);
      band.position.copy(cam.position);
      // player
      const bob = Math.sin(st.t * 2.2) * 0.12;
      player.position.set(st.x, HOVER_Y + bob + bendY(st.x, st.z), st.z);
      player.rotation.y = Math.PI - st.face;
      mini?.tick?.(dt);
      setBlob(nStatic, st.x, st.z, 1.2);
      // friends
      let bi = nStatic + 1;
      const seen = new Set<number>();
      for (const f of st.friends) {
        seen.add(f.id);
        let o = friendObjs.get(f.id);
        if (!o) {
          o = new THREE.Mesh(fGeo, fMats[f.who] ?? fMats[1]);
          friendObjs.set(f.id, o);
          scene.add(o);
        }
        const s = 3.6 * (f.taken ? 1 - f.pop : 1);
        o.visible = s > 0.02;
        const y = f.y + Math.sin(st.t * 2 + f.ph) * 0.15;
        o.position.set(f.x, y + s * 0.32, f.z);
        o.quaternion.copy(cam.quaternion);
        o.scale.set(s * (1 + Math.sin(st.t * 9 + f.ph) * 0.04), s, 1);
        if (bi < blobMesh.count) setBlob(bi++, f.x, f.z, 0.55 * (s / 3) * (fMats[f.who]?.visible ? 1 : 0));
      }
      for (; bi < blobMesh.count; bi++) setBlob(bi, 0, -999, 0);
      for (const [id, o] of friendObjs) if (!seen.has(id)) (scene.remove(o), friendObjs.delete(id));
      blobMesh.instanceMatrix.needsUpdate = true;
      renderer.render(scene, cam);
    };
    loop();

    const proj = (x: number, y: number, z: number) => {
      v3.set(x, y + bendY(x, z), z).project(cam);
      const r = renderer.domElement.getBoundingClientRect();
      return { x: r.left + ((v3.x + 1) / 2) * r.width, y: r.top + ((1 - v3.y) / 2) * r.height, z: v3.z };
    };
    onView({
      pick(x, y) {
        let best: { kind: 'friend'; id: number } | null = null, bd = 46;
        for (const f of st.friends) {
          if (f.taken) continue;
          const p = proj(f.x, f.y + 1, f.z);
          const d = Math.hypot(p.x - x, p.y - y);
          if (d < bd) (bd = d), (best = { kind: 'friend', id: f.id });
        }
        if (best) return best;
        for (const t of st.trees) {
          const H = t.h;
          const top = proj(t.x, H, t.z), bot = proj(t.x, 0, t.z);
          const half = Math.abs(bot.y - top.y) * 0.45;
          if (Math.abs(x - top.x) < half && y > top.y - 10 && y < bot.y) return t.kind === 'home' ? { kind: 'home' } : t.kind === 'plain' ? null : { kind: 'tree', uid: t.uid };
        }
        return null;
      },
      anchor() {
        const p = proj(st.x, HOVER_Y + 0.6, st.z);
        return { x: p.x, y: p.y };
      },
      stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, fps }),
    });
    (window as unknown as { __meadow?: unknown }).__meadow = { st, renderer, scene, cam };

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      mini?.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);
  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />;
}
