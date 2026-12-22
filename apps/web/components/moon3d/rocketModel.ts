import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMat } from './paint';
import { ROCKET, rocketIdle, rocketYawToward, DEFAULT_CAM_XZ, type RocketPlace } from '@/lib/moon3d/rocket';

/**
 * The modelled Moon rocket (public/lab/moon/rocket.glb: Tripo multiview of the owner's concept 1, cleaned by scripts/moonassets/rocket-process.mjs): two meshes, 'base' (the quilted pad and
 * the cloud puffs) and 'rocket' (nose, body, porthole, fins), ~3.2k triangles in total, ONE baked texture (no emissive, no glow), toon-lit like the sofa. Two draws. The rocket rocks a
 * hair about the pad's top (rocketIdle); the base stays still. Loaded before the plaza shows (like the sofa and the shell); null = no rocket.
 */
export const ROCKET_URL = '/lab/moon/rocket.glb';
export type RocketData = { scene: THREE.Object3D; tris: number };
let cache: Promise<RocketData | null> | null = null;
export function loadRocketGlb(): Promise<RocketData | null> {
  cache ??= (async () => {
    try {
      const g = await new GLTFLoader().loadAsync(ROCKET_URL);
      const need = ['base', 'rocket'].filter((n) => !(g.scene.getObjectByName(n) as THREE.Mesh | undefined)?.isMesh);
      if (need.length) throw new Error(`rocket.glb has no ${need.join(', ')} mesh`);
      let tris = 0;
      g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
      return { scene: g.scene, tris };
    } catch (e) { console.warn('moon3d: rocket.glb failed, no rocket', e); return null; }
  })();
  return cache;
}

export type RocketBuild = { group: THREE.Group; tris: number; update: (t: number) => void; place: (p: RocketPlace) => void; dispose: () => void };
export function buildRocket(data: RocketData, place: RocketPlace, decorate: <M extends THREE.Material>(m: M, key: string) => M, reduced = false): RocketBuild {
  const src = data.scene.clone(true);
  const mats: THREE.Material[] = [];
  src.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const old = m.material as THREE.MeshStandardMaterial;
    const nm = decorate(toonMat({ map: old.map ?? null, color: new THREE.Color(1, 1, 1), side: THREE.FrontSide }), 'rocket' + mats.length);
    if (nm.map) nm.map.colorSpace = THREE.SRGBColorSpace;
    m.material = nm; mats.push(nm);
  });
  const base = src.getObjectByName('base') as THREE.Mesh, rocket = src.getObjectByName('rocket') as THREE.Mesh;
  // the rocket rocks about a pivot on the pad's top: it sits in a pivot group, the mesh moved back down
  const pivot = new THREE.Group();
  pivot.position.y = ROCKET.padTopY;
  rocket.position.y -= ROCKET.padTopY;
  rocket.parent?.add(pivot);
  pivot.add(rocket);
  const group = new THREE.Group();
  group.name = 'moon-rocket';
  group.add(src);
  const put = (p: RocketPlace) => { group.scale.setScalar(p.h); group.position.set(p.x, 0, p.z); group.rotation.y = rocketYawToward(p, DEFAULT_CAM_XZ.x, DEFAULT_CAM_XZ.z); };
  put(place);
  void base;
  return {
    group, tris: data.tris, place: put,
    update: (t) => { const i = rocketIdle(t, reduced); pivot.rotation.set(i.rx, 0, i.rz); pivot.position.y = ROCKET.padTopY + i.dy; },
    dispose: () => { mats.forEach((m) => m.dispose()); },
  };
}
