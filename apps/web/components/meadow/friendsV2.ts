import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '@/lib/meadow/world';
import { bend, canvasTex, plushNormals, toon } from './look';

/**
 * Friends as "v2" (client 2026-12-18, design design/style-ac/planetmini/rounds/r63-friend-leaf-arms.jpg): the friend's own head on a small
 * round dotted body with a fur collar, two long leaf-wings set low like arms, a tiny acorn charm. Procedural, shared and instanced:
 *   body (1 draw, per-friend colour + dots), collar + acorn (1 draw), leaf-arms (1 draw; the flap is done in the vertex shader from a
 *   per-instance phase / rate, so no matrices per arm), full 3D heads only for the nearest few (1 draw each), the others wear their
 *   member's head as a small card (1 instanced draw from the baked atlas). Units: 1 = the whole figure's height.
 */
export const LEAF_COLS = ['#f4806a', '#f5c842', '#b993ef', '#f7a86e', '#f1dfae', '#78b6ef'];
export const BODY_COLS = ['#fde3dc', '#fff2c6', '#ece2fb', '#fde6d4', '#fffaf0', '#e3f0fc'];
const DOT_COLS = ['#f4937e', '#e8b742', '#a989e0', '#f09a66', '#d9c49a', '#6fa8de'];

/** friends' look: 'butterfly' (default, client 2026-12-18: an extra-small body with big butterfly wings) or 'leaf' (?friend=leaf, the v2 leaf arms) */
export const FRIEND_LOOK: 'butterfly' | 'leaf' = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('friend') === 'leaf' ? 'leaf' : 'butterfly';
const BF = FRIEND_LOOK === 'butterfly';
const QS = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
/** head size relative to the body / wings (client hypothesis 2026-12-18: a hero-sized head on a tiny body reads creepy): ?headscale=, default 0.6 for the butterfly */
const HEAD_SCALE = Math.min(1.2, Math.max(0.3, Number(QS.get('headscale') ?? (BF ? 0.6 : 1)) || (BF ? 0.6 : 1)));
export const HEAD = { y: BF ? 0.3 : 0.36, h: 0.62 * HEAD_SCALE };
/** ?head=face: every near friend wears a "pillow" head (the member's baked front face card bulged into a dome, a hair-coloured dome behind; 256 tris, one instanced draw) instead of the full 3D head */
export const HEAD_MODE: 'full' | 'face' = QS.get('head') === 'face' ? 'face' : 'full';
/** the pillow head: front dome (face card) + back dome (hair colour), unit square, bottom at y 0 */
function pillowGeo() {
  const dome = (back: boolean) => {
    const g = new THREE.PlaneGeometry(1, 1, 8, 8);
    const pa = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i) * 2, y = pa.getY(i) * 2;
      const r2 = Math.min(1, x * x * 0.8 + y * y * 0.8);
      pa.setZ(i, 0.02 + 0.3 * (1 - r2));
    }
    g.computeVertexNormals();
    if (back) g.rotateY(Math.PI);
    g.setAttribute('aBack', new THREE.BufferAttribute(new Float32Array(pa.count).fill(back ? 1 : 0), 1));
    return g;
  };
  const g = mergeGeometries([dome(false), dome(true)]);
  g.translate(0, 0.5, 0);
  return g;
}
/** the second wing colour (spots / bands) per friend */
const WING2 = ['#fff3c4', '#f47f6b', '#fff6e0', '#8f74d8', '#f08a6a', '#fffbe8'];

/** the leaf: a soft painted leaf (white, tinted per friend) with a vein, a soft brown rim and a rounded "mitten" tip */
function leafTex() {
  return canvasTex(256, 128, (g) => {
    const path = () => {
      g.beginPath();
      g.moveTo(8, 64);
      g.bezierCurveTo(60, 6, 170, 10, 236, 44);
      g.bezierCurveTo(254, 54, 254, 78, 236, 86);
      g.bezierCurveTo(170, 118, 60, 122, 8, 64);
      g.closePath();
    };
    path();
    g.fillStyle = '#ffffff';
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(110,74,46,0.75)';
    g.stroke();
    g.save();
    path();
    g.clip();
    // soft shading toward the lower edge, a mid vein and side veins
    const gr = g.createLinearGradient(0, 20, 0, 120);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(1, 'rgba(120,90,80,0.22)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = 'rgba(120,90,70,0.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(14, 64);
    g.quadraticCurveTo(130, 58, 238, 64);
    g.stroke();
    g.lineWidth = 2;
    for (let k = 1; k < 6; k++) {
      const x = k * 38;
      g.beginPath();
      g.moveTo(x, 62);
      g.quadraticCurveTo(x + 18, 46, x + 30, 30);
      g.moveTo(x, 64);
      g.quadraticCurveTo(x + 18, 82, x + 30, 98);
      g.stroke();
    }
    g.restore();
  });
}

/**
 * a butterfly wing pair texture (one side; mirrored by the geometry's uv): alpha = wing shape, R = base, G = spot / band mask, B = the soft
 * dark rim and veins; the shader paints base = instance colour, spots = second colour (aWing2)
 */
function wingTex() {
  return canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    const upper = () => { g.beginPath(); g.moveTo(10, 150); g.bezierCurveTo(40, 40, 170, -10, 236, 40); g.bezierCurveTo(262, 70, 230, 128, 150, 140); g.closePath(); };
    const lower = () => { g.beginPath(); g.moveTo(10, 150); g.bezierCurveTo(70, 150, 190, 150, 200, 200); g.bezierCurveTo(206, 246, 120, 258, 70, 220); g.bezierCurveTo(40, 200, 20, 175, 10, 150); g.closePath(); };
    for (const sh of [upper, lower]) {
      sh();
      g.fillStyle = 'rgb(255,0,0)';
      g.fill();
      g.lineWidth = 9;
      g.strokeStyle = 'rgb(255,0,255)';
      g.stroke();
    }
    // spots and a band (G)
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgb(0,255,0)';
    for (const [x, y, r] of [[190, 52, 16], [150, 40, 10], [212, 86, 9], [150, 200, 14], [112, 222, 9]] as [number, number, number][]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 14;
    g.strokeStyle = 'rgb(0,255,0)';
    g.beginPath();
    g.moveTo(70, 120);
    g.quadraticCurveTo(140, 96, 196, 118);
    g.stroke();
    // veins (B)
    g.lineWidth = 3;
    g.strokeStyle = 'rgb(0,0,150)';
    for (const [x, y] of [[200, 40], [220, 100], [180, 200], [100, 220]] as [number, number][]) {
      g.beginPath();
      g.moveTo(14, 150);
      g.quadraticCurveTo((14 + x) / 2, (150 + y) / 2 - 10, x, y);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }, false);
}
/** two big wing cards (one per side, slightly bent along the body and angled back so they never go edge-on), pivot at the body */
function wingsGeo() {
  const one = (side: number) => {
    const pos: number[] = [], uv: number[] = [], sd: number[] = [], idx: number[] = [];
    // 3 x 3 grid: u along the span (0 at the body), v up; a gentle cup (z back toward the tips)
    const N = 3;
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const u = i / N, v = j / N;
        const x = side * (0.03 + u * 0.62);
        const y = 0.06 + v * 0.62;
        const z = -0.05 - u * u * 0.12 - (v - 0.5) * (v - 0.5) * 0.06;
        pos.push(x, y, z);
        uv.push(u, v);
        sd.push(side);
      }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
        if (side > 0) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(sd, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  return mergeGeometries([one(1), one(-1)]);
}

/** the leaf-arm card: a gently curved strip from the shoulder outwards (+x), 8 segments; both arms in one geometry (aSide = ±1) */
function armsGeo() {
  const one = (side: number) => {
    const N = 8, pos: number[] = [], uv: number[] = [], sd: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = side * (0.12 + t * 0.56);
      // droop a little, curve forward at the tip
      const y = 0.29 - t * 0.06 - t * t * 0.05;
      const z = 0.03 + t * t * 0.09;
      const w = 0.14 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)) + 0.025;
      pos.push(x, y + w, z, x, y - w, z);
      const u = side > 0 ? t : t; // the texture runs from base (u 0) to tip (u 1) on both sides
      uv.push(u, 1, u, 0);
      sd.push(side, side);
      if (i < N) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(sd, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  return mergeGeometries([one(1), one(-1)]);
}

/** the round body (dots are painted in the shader), the collar and the acorn (vertex coloured, not tinted) */
function bodyGeo() {
  const g = new THREE.SphereGeometry(BF ? 0.1 : 0.17, 12, 9);
  g.scale(1, 0.95, 1);
  g.translate(0, BF ? 0.22 : 0.25, 0);
  g.deleteAttribute('uv');
  return g;
}
function extrasGeo() {
  const col = (g: THREE.BufferGeometry, hex: string) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g.index ? g.toNonIndexed() : g;
  };
  const collar = new THREE.TorusGeometry(BF ? 0.075 : 0.115, BF ? 0.032 : 0.045, 6, 14);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, BF ? 0.31 : 0.395, 0);
  const nut = new THREE.SphereGeometry(0.05, 8, 6);
  nut.scale(1, 1.15, 1);
  nut.translate(0, BF ? 0.06 : 0.02, 0);
  const cap = new THREE.SphereGeometry(0.055, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.scale(1, 0.6, 1);
  cap.translate(0, BF ? 0.095 : 0.055, 0);
  const string = new THREE.CylinderGeometry(0.006, 0.006, 0.05, 4);
  string.translate(0, BF ? 0.13 : 0.095, 0);
  return mergeGeometries([col(collar, '#fff6e6'), col(nut, '#b4743f'), col(cap, '#7a5233'), col(string, '#7a5233')]);
}

type HeadPart = { geo: THREE.BufferGeometry; map: THREE.Texture | null };
/** a member's head GLB: first mesh, plain floats, front to +z (yaw), unit height, neck at y 0 (same cut as the planet-mini rig) */
export function loadHead(url: string, yawDeg: number): Promise<HeadPart | null> {
  return new Promise((ok) => {
    const l = new GLTFLoader();
    l.setMeshoptDecoder(MeshoptDecoder);
    l.load(
      url,
      (gq) => {
        let mesh: THREE.Mesh | null = null;
        gq.scene.updateMatrixWorld(true);
        gq.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
        if (!mesh) return ok(null);
        const m0 = mesh as THREE.Mesh;
        const src = m0.geometry;
        const g = new THREE.BufferGeometry();
        for (const k of ['position', 'normal', 'uv']) {
          const at = src.attributes[k] as THREE.BufferAttribute | undefined;
          if (!at) continue;
          const f = new Float32Array(at.count * at.itemSize);
          for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c);
          g.setAttribute(k, new THREE.BufferAttribute(f, at.itemSize));
        }
        if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
        g.applyMatrix4(m0.matrixWorld);
        g.rotateY(THREE.MathUtils.degToRad(yawDeg));
        g.computeBoundingBox();
        const b = g.boundingBox!;
        const h = b.max.y - b.min.y;
        g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
        g.scale(1 / h, 1 / h, 1 / h);
        if (!g.attributes.normal) g.computeVertexNormals();
        const map = (m0.material as THREE.MeshStandardMaterial).map ?? null;
        if (map) map.colorSpace = THREE.SRGBColorSpace;
        ok({ geo: g, map });
      },
      undefined,
      () => ok(null),
    );
  });
}

export type FriendDraw = { x: number; y: number; z: number; face: number; s: number; who: number; flap: number; ph: number; head: 'full' | 'card' };
export function createFriendsV2(keep: <T extends { dispose(): void }>(x: T) => T, max: number, cardTex: THREE.Texture) {
  const group = new THREE.Group();
  const flapU = { value: 0 };
  // body: per-instance colour, dots from the object-space direction
  const bodyMat = keep(toon({ color: 0xffffff }, 'fbody'));
  {
    const prev = bodyMat.onBeforeCompile;
    bodyMat.onBeforeCompile = (sh, r) => {
      prev?.call(bodyMat, sh, r);
      sh.vertexShader = 'attribute vec3 aDot;\nvarying vec3 vDot;\nvarying vec3 vBP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDot = aDot;\nvBP = normalize(position - vec3(0.0, 0.25, 0.0));');
      sh.fragmentShader = 'varying vec3 vDot;\nvarying vec3 vBP;\n' + sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  { float a = atan(vBP.z, vBP.x) * 3.0, b = acos(clamp(vBP.y, -1.0, 1.0)) * 3.2;
    vec2 c = vec2(a, b + 0.5 * floor(a / 3.1416));
    vec2 f = fract(c / 3.1416 * vec2(1.6, 1.0)) - 0.5;
    float d = smoothstep(0.2, 0.15, length(f));
    diffuseColor.rgb = mix(diffuseColor.rgb, vDot, d * 0.9); }`,
      );
    };
    const k0 = bodyMat.customProgramCacheKey.bind(bodyMat);
    bodyMat.customProgramCacheKey = () => k0() + 'dots';
  }
  const bGeo = keep(plushNormals(bodyGeo(), 0, 0.25, 0, 0.3));
  const aDot = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  bGeo.setAttribute('aDot', aDot);
  const body = new THREE.InstancedMesh(bGeo, bodyMat, max);
  body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  const extras = new THREE.InstancedMesh(keep(extrasGeo()), keep(toon({ vertexColors: true }, 'fx2')), max);
  // leaf-arms: the flap in the vertex shader (rotation about the shoulder, mirrored per side)
  const leafMat = keep(bend(new THREE.MeshToonMaterial({ map: keep(BF ? wingTex() : leafTex()), alphaTest: 0.5, side: THREE.DoubleSide, gradientMap: (bodyMat as THREE.MeshToonMaterial).gradientMap }), BF ? 'fwing' : 'fleaf'));
  {
    const prev = leafMat.onBeforeCompile;
    leafMat.onBeforeCompile = (sh, r) => {
      sh.uniforms.uFlapT = flapU;
      sh.vertexShader = 'uniform float uFlapT;\nattribute float aSide;\nattribute vec2 aFlap;\nattribute vec3 aWing2;\nvarying vec3 vWing2;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        BF
          ? `#include <begin_vertex>
  { // butterfly: both wings swing back about the body's vertical axis (mirrored), never fully edge-on (0.25 .. 1.1 rad)
    vWing2 = aWing2;
    float ang = (0.68 + 0.42 * sin(uFlapT * aFlap.x + aFlap.y)) * aSide;
    float c = cos(ang), s = sin(ang);
    transformed = vec3(transformed.x * c + transformed.z * s, transformed.y, -transformed.x * s + transformed.z * c); }`
          : `#include <begin_vertex>
  { vWing2 = aWing2;
    float ang = (0.18 + 0.32 * sin(uFlapT * aFlap.x + aFlap.y)) * aSide;
    vec3 piv = vec3(0.12 * aSide, 0.29, 0.03);
    vec3 p = transformed - piv;
    float c = cos(ang), s = sin(ang);
    transformed = piv + vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }`,
      );
      if (BF)
        sh.fragmentShader = 'varying vec3 vWing2;\n' + sh.fragmentShader
          .replace('#include <map_fragment>', 'vec4 wingS = texture2D(map, vMapUv);\n  diffuseColor.a *= wingS.a;')
          .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vWing2, wingS.g) * (1.0 - 0.55 * wingS.b);');
      prev?.call(leafMat, sh, r);
    };
  }
  const aGeo = keep(BF ? wingsGeo() : armsGeo());
  const aWing2 = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  aGeo.setAttribute('aWing2', aWing2);
  const aFlap = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
  aGeo.setAttribute('aFlap', aFlap);
  const arms = new THREE.InstancedMesh(aGeo, leafMat, max);
  arms.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  // head cards (members' heads from the baked atlas rows 2-3) for the friends without a full 3D head
  const cardGeo = keep(new THREE.PlaneGeometry(1, 1));
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  cardGeo.setAttribute('aCell', aCell);
  const cardMat = keep(bend(new THREE.MeshBasicMaterial({ map: cardTex, alphaTest: 0.5, side: THREE.DoubleSide }), 'fhc'));
  {
    const prev = cardMat.onBeforeCompile;
    cardMat.onBeforeCompile = (sh, r) => {
      prev?.call(cardMat, sh, r);
      sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (uv + vec2(mod(aCell, 4.0), floor(aCell / 4.0))) * vec2(0.25, 0.25);\n#endif');
    };
    const k0 = cardMat.customProgramCacheKey.bind(cardMat);
    cardMat.customProgramCacheKey = () => k0() + 'hc';
  }
  const cards = new THREE.InstancedMesh(cardGeo, cardMat, max);
  // pillow heads (?head=face): the same atlas cells, lit (toon), turned with the friend; the back dome takes the hair colour from the top of the card
  const pGeo = keep(pillowGeo());
  const pCell = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  pGeo.setAttribute('aCell', pCell);
  const pMat = keep(toon({ map: cardTex, alphaTest: 0.5, side: THREE.DoubleSide, color: 0xffffff }, 'fpillow'));
  {
    const prev = pMat.onBeforeCompile;
    pMat.onBeforeCompile = (sh, r) => {
      prev?.call(pMat, sh, r);
      sh.vertexShader = 'attribute float aCell;\nattribute float aBack;\nvarying float vBack;\nvarying vec2 vCell0;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvCell0 = vec2(mod(aCell, 4.0), floor(aCell / 4.0)) * 0.25;\nvMapUv = vCell0 + uv * 0.25;\n#endif\nvBack = aBack;');
      sh.fragmentShader = 'varying float vBack;\nvarying vec2 vCell0;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (vBack > 0.5) diffuseColor.rgb = texture2D(map, vCell0 + vec2(0.5, 0.86) * 0.25).rgb * 0.92;`);
    };
    const k0 = pMat.customProgramCacheKey.bind(pMat);
    pMat.customProgramCacheKey = () => k0() + 'pillow';
  }
  const pillows = new THREE.InstancedMesh(pGeo, pMat, max);
  for (const m of [body, extras, arms, cards, pillows]) (m.frustumCulled = false), (m.count = 0), group.add(m);
  // full heads: a few plain meshes per member geometry, reused
  const headParts: (HeadPart | null)[] = [];
  const headMats: (THREE.Material | null)[] = [];
  const headPool: THREE.Mesh[] = [];
  const setHeads = (parts: (HeadPart | null)[]) => {
    parts.forEach((p, i) => {
      headParts[i] = p;
      headMats[i] = p ? keep(toon({ map: p.map ?? undefined, color: 0xffffff }, 'fhead')) : null;
    });
  };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  return {
    group,
    setHeads,
    /** draw these friends this frame (nearest first); time drives the leaf flap */
    update(list: FriendDraw[], t: number, cam: THREE.Camera) {
      flapU.value = t;
      let n = 0, nc = 0, nh = 0, np = 0;
      for (const f of list) {
        if (n >= max) break;
        q.setFromEuler(e.set(0, f.face, 0));
        m.compose(p.set(f.x, f.y, f.z), q, sc.set(f.s, f.s, f.s));
        body.setMatrixAt(n, m);
        extras.setMatrixAt(n, m);
        arms.setMatrixAt(n, m);
        const k = f.who % LEAF_COLS.length;
        body.setColorAt(n, c.set(BODY_COLS[k]));
        aDot.setXYZ(n, ...(c.set(DOT_COLS[k]).toArray() as [number, number, number]));
        arms.setColorAt(n, c.set(LEAF_COLS[k]));
        aWing2.setXYZ(n, ...(c.set(WING2[k]).toArray() as [number, number, number]));
        aFlap.setXY(n, f.flap, f.ph);
        if (HEAD_MODE === 'face') {
          const hs = HEAD.h * 1.05 * f.s;
          pillows.setMatrixAt(np, m.compose(p.set(f.x, f.y + (HEAD.y - HEAD.h * 0.06) * f.s, f.z), q, sc.set(hs, hs, hs)));
          pCell.setX(np++, 8 + (f.who % 6));
        } else if (f.head === 'full' && headParts[f.who % headParts.length]) {
          let h = headPool[nh];
          const part = headParts[f.who % headParts.length]!;
          if (!h) (h = new THREE.Mesh(part.geo, headMats[f.who % headParts.length]!)), (h.frustumCulled = false), headPool.push(h), group.add(h);
          h.geometry = part.geo;
          h.material = headMats[f.who % headParts.length]!;
          h.visible = true;
          h.position.set(f.x, f.y + HEAD.y * f.s, f.z);
          h.quaternion.copy(q);
          h.scale.setScalar(HEAD.h * f.s);
          nh++;
        } else {
          // a head card facing the camera, sitting on the collar
          p.set(f.x, f.y + (HEAD.y + HEAD.h * 0.46) * f.s, f.z);
          cards.setMatrixAt(nc, m.compose(p, cam.quaternion, sc.set(HEAD.h * 1.05 * f.s, HEAD.h * 1.05 * f.s, 1)));
          aCell.setX(nc++, 8 + (f.who % 6));
        }
        n++;
      }
      for (let i = nh; i < headPool.length; i++) headPool[i].visible = false;
      body.count = extras.count = arms.count = n;
      cards.count = nc;
      pillows.count = np;
      pCell.needsUpdate = true;
      for (const im of [body, extras, arms, cards, pillows]) im.instanceMatrix.needsUpdate = true;
      if (body.instanceColor) body.instanceColor.needsUpdate = true;
      if (arms.instanceColor) arms.instanceColor.needsUpdate = true;
      aDot.needsUpdate = aFlap.needsUpdate = aCell.needsUpdate = aWing2.needsUpdate = true;
    },
    /** a stand-alone figure (for baking the far cards): returns a group with plain meshes in the given member's colours */
    figure(who: number) {
      const g = new THREE.Group();
      const k = who % LEAF_COLS.length;
      const bm = new THREE.InstancedMesh(bGeo, bodyMat, 1);
      bm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
      bm.setColorAt(0, new THREE.Color(BODY_COLS[k]));
      const dot = new THREE.InstancedBufferAttribute(new Float32Array(new THREE.Color(DOT_COLS[k]).toArray()), 3);
      void dot;
      const xm = new THREE.InstancedMesh(extras.geometry, extras.material, 1);
      const am = new THREE.InstancedMesh(aGeo, leafMat, 1);
      am.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
      am.setColorAt(0, new THREE.Color(LEAF_COLS[k]));
      for (const im of [bm, xm, am]) (im.setMatrixAt(0, new THREE.Matrix4()), g.add(im));
      const part = headParts[who % Math.max(1, headParts.length)];
      if (part) {
        const h = new THREE.Mesh(part.geo, headMats[who % headParts.length]!);
        h.position.y = HEAD.y;
        h.scale.setScalar(HEAD.h);
        g.add(h);
      }
      return g;
    },
    /** the head alone (for baking the head cards) */
    headMesh(who: number) {
      const part = headParts[who % Math.max(1, headParts.length)];
      return part ? new THREE.Mesh(part.geo, headMats[who % headParts.length]!) : null;
    },
    tris() {
      const tb = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
      return { body: tb(bGeo), extras: tb(extras.geometry), arms: tb(aGeo), head: headParts[0] ? tb(headParts[0].geo) : 0, pillow: tb(pGeo), headScale: HEAD_SCALE, headMode: HEAD_MODE };
    },
  };
}
void rng;
