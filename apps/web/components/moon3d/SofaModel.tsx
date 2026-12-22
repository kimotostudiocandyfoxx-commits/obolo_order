import * as THREE from 'three';
import { SOFA, TABLE, seatPoses, sofaGeom, type SeatPose, type SofaParams } from '@/lib/moon3d/params';
import { PAL, fluffTex, toonMat } from './paint';
import type { ObstacleLayout } from '@/lib/moon3d/walk';

/**
 * THE REPLACEABLE SOFA MODULE (placeholder). The final sofa design replaces this file; the rest of the Moon 3D code only uses this contract:
 *   buildSofa(params?) -> { group, seats }
 *   group : everything standing in the plaza centre (sofa, the small round side table), arc centre at the origin, opening toward +z, ground at y = 0
 *   seats : where each person lies (SeatPose from lib/moon3d/params.ts); the lying figure's up axis follows `up`, its front follows `front`
 * Size and recline are the constants SOFA / TABLE in lib/moon3d/params.ts (default: ~3.0 avatar heights long, reclined ~52 deg, head end higher).
 * Look: a smooth pastel shell outside, a fluffy cream seat inside (the owner's two references). Placeholder crescent = partial lathe round the centre.
 */
export type SofaBuild = { group: THREE.Group; seats: SeatPose[]; /** null = the placeholder crescent (walk.ts defaults) */ obstacles: (ObstacleLayout & { box?: { hx: number; hz: number } }) | null; /** radius of everything standing (ring / crescent), for the dome */ radius: number; /** the table's top centre, where Bluena stands */ tableTop: THREE.Vector3; dispose: () => void };

function lathe(pts: [number, number][], span: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 20, Math.PI - span / 2, span);
  return new THREE.Mesh(g, mat);
}

export function buildSofa(p: SofaParams = SOFA): SofaBuild {
  const g = sofaGeom(p);
  const group = new THREE.Group();
  const yTop = p.footY + g.rise;
  const shellMat = toonMat({ color: PAL.shell, side: THREE.DoubleSide });
  const fluff = fluffTex();
  fluff.repeat.set(7, 15);
  const cushMat = toonMat({ color: '#ffffff', map: fluff, side: THREE.DoubleSide });
  const shell = lathe([
    [p.rIn + 0.12, 0], [g.rOut + 0.3, 0], [g.rOut + 0.3, yTop + 0.45], [g.rOut + 0.05, yTop + 0.56], [g.rOut - 0.12, yTop + 0.2],
    [g.rOut - 0.12, yTop - p.thick], [p.rIn + 0.12, p.footY - p.thick], [p.rIn + 0.12, 0],
  ], g.span + 0.22, shellMat);
  const cushion = lathe([[p.rIn, p.footY], [g.rOut, yTop], [g.rOut, yTop - p.thick], [p.rIn, p.footY - p.thick], [p.rIn, p.footY]], g.span, cushMat);
  // low-side rolled front edge of the seat
  const roll = lathe((() => { const pts: [number, number][] = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2; pts.push([p.rIn + 0.02 + Math.cos(a) * 0.13, p.footY - 0.02 + Math.sin(a) * 0.13]); } return pts; })(), g.span, cushMat);
  group.add(shell, cushion, roll);
  // pillows at the head end of each seat
  const seats = seatPoses(p);
  const pillowGeo = new THREE.SphereGeometry(0.3, 10, 7);
  const pillowMat = toonMat({ color: '#ffd9e2' });
  for (const s of seats) {
    const m = new THREE.Mesh(pillowGeo, pillowMat);
    m.position.set(s.origin.x + s.up.x * 1.28 + s.front.x * 0.14, s.origin.y + s.up.y * 1.28 + s.front.y * 0.14, s.origin.z + s.up.z * 1.28 + s.front.z * 0.14);
    m.scale.set(1.15, 0.5, 0.8);
    m.lookAt(m.position.clone().add(new THREE.Vector3(s.up.x, s.up.y, s.up.z)));
    group.add(m);
  }
  // the small round side table in the middle of the crescent
  const wood = toonMat({ color: PAL.wood });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(TABLE.r, TABLE.r, 0.05, 18), wood);
  top.position.y = TABLE.h;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, TABLE.h, 8), toonMat({ color: '#c9a574' }));
  stem.position.y = TABLE.h / 2;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 14), wood);
  foot.position.y = 0.02;
  group.add(top, stem, foot);
  group.name = 'sofa';
  const geos = new Set<THREE.BufferGeometry>();
  group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) geos.add(m.geometry); });
  return { group, seats, obstacles: null, radius: g.rimR + 0.3, tableTop: new THREE.Vector3(0, TABLE.h + 0.03, 0), dispose: () => { geos.forEach((x) => x.dispose()); fluff.dispose(); } };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// the real Tripo models (owner-approved): sofa A /lab/moon/sofa.glb (3.0 long on x, 1.69 deep) or sofa B /lab/moon/sofa_b.glb (2.21 deep), and
// /lab/moon/cloudring.glb (4.4 wide, 1.0 tall). Preloaded before the plaza shows (preloadSofaAssets); buildSofaGlb() then builds synchronously from the cache.
// ---------------------------------------------------------------------------------------------------------------------------------
import { tintMember } from './memberTint';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLB_RING, GLB_SOFAS, RING_FLOOR, RING_SCALE_Y, RING_TINT, SOFA_LIFT, SOFA_TINT, SOFA_YAW, glbSeats, type SofaVariant } from '@/lib/moon3d/sofaGlb';

type Cache = { sofa: THREE.Object3D; ring: THREE.Object3D };
const caches: Partial<Record<SofaVariant, Cache | null>> = {};
const loading: Partial<Record<SofaVariant, Promise<Cache | null>>> = {};
export function preloadSofaAssets(v: SofaVariant = 'a'): Promise<Cache | null> {
  loading[v] ??= (async () => {
    try {
      const l = new GLTFLoader();
      l.setMeshoptDecoder(MeshoptDecoder);
      const [s, r] = await Promise.all([l.loadAsync(GLB_SOFAS[v].url), l.loadAsync(GLB_RING)]);
      caches[v] = { sofa: s.scene, ring: r.scene };
    } catch (e) { console.warn('moon3d: sofa / ring glb failed, using the placeholder', e); caches[v] = null; }
    return caches[v] ?? null;
  })();
  return loading[v]!;
}

/** flat / toon-friendly: the baked texture kept, roughness 1 / metalness 0 look through the plaza's toon ramp (no specular) */
function toToon(o: THREE.Object3D, tint = 1): THREE.Material[] {
  const mats: THREE.Material[] = [];
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const old = m.material as THREE.MeshStandardMaterial;
    const nm = toonMat({ map: old.map ?? null, color: new THREE.Color(tint, tint, tint), side: THREE.FrontSide });
    if (nm.map) nm.map.colorSpace = THREE.SRGBColorSpace;
    m.material = nm; mats.push(nm);
  });
  return mats;
}

/** the real sofa + ring + a small table, with the hand-set seat anchors (lib/moon3d/sofaGlb.ts); null when the glb files are not loaded */
export function buildSofaGlb(v: SofaVariant = 'a', decorate: <M extends THREE.Material>(m: M, key: string) => M = (m) => m, heroH = 1): SofaBuild | null {
  const cache = caches[v];
  if (!cache) return null;
  const S = GLB_SOFAS[v];
  const group = new THREE.Group();
  const ring = cache.ring.clone(true);
  ring.scale.set(1, RING_SCALE_Y, 1);
  const sofa = cache.sofa.clone(true);
  sofa.rotation.y = SOFA_YAW;
  sofa.position.y = SOFA_LIFT;
  const sofaMats = toToon(sofa, SOFA_TINT);
  const mats = [...toToon(ring, RING_TINT), ...sofaMats].map((m, i) => decorate(m, 'sofa' + i));
  sofaMats.forEach((m) => tintMember(m as THREE.MeshToonMaterial, v === 'a' ? 'sofa' : 'sofa_b')); // member colour (?mc=, off by default)
  group.add(ring, sofa);
  const wood = decorate(toonMat({ color: PAL.wood }), 'wood');
  const T = S.table;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(T.r, T.r, 0.04, 16), wood);
  top.position.set(T.x, T.h + RING_FLOOR, T.z);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, T.h, 8), decorate(toonMat({ color: '#c9a574' }), 'stem'));
  stem.position.set(T.x, T.h / 2 + RING_FLOOR, T.z);
  group.add(top, stem);
  group.name = 'sofa-glb';
  const hit = (p: { x: number; z: number }, m: number) => {
    const c = Math.cos(-SOFA_YAW), s = Math.sin(-SOFA_YAW);
    const lx = p.x * c - p.z * s, lz = p.x * s + p.z * c;
    return Math.abs(lx) < S.box.hx + m && Math.abs(lz) < S.box.hz + m;
  };
  const geos = new Set<THREE.BufferGeometry>();
  group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) geos.add(m.geometry); });
  return {
    group, seats: glbSeats(v, heroH), obstacles: { sofaHit: hit, table: { x: T.x, z: T.z, r: T.r }, radius: 2.3, box: S.box }, radius: 2.3,
    tableTop: new THREE.Vector3(T.x, T.h + RING_FLOOR + 0.03, T.z),
    dispose: () => { mats.forEach((m) => m.dispose()); top.geometry.dispose(); stem.geometry.dispose(); },
  };
}
