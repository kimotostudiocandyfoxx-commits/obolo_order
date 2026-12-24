import * as THREE from 'three';
import { PAL, eyeTex, tabardTex } from './templeArt';
import { T, TR, merge, paint, type Decorate, type Part } from './hallBuild';

/**
 * MONBAN (門番, the gatekeeper): a short round hooded figure, built from primitives (the concept art monban.webp has no clean cut-out: it is painted on its own background): a lavender bell cloak
 * with a cream hem, a big hood with a dark face opening and the one pale-gold eye emblem, two dark mitten hands, a tabard with three stars, a little ringed-planet pendant. About 1.05 avatar
 * heights tall (the hero is 1.26: shorter and rounder). 3 draws. Idle: a slow breath (squash) and a small bob; it turns toward the hero when the hero is near.
 */
export type Monban = { group: THREE.Group; update: (t: number, hero: { x: number; z: number }, dt: number) => void; headTopY: number; dispose: () => void };

export function buildMonban(o: { decorate: Decorate; stoneMat: THREE.Material; at: { x: number; z: number }; outlineMat?: THREE.Material | null }): Monban {
  const disposables: { dispose(): void }[] = [];
  const keep = <T2 extends { dispose(): void }>(x: T2) => (disposables.push(x), x);
  const parts: Part[] = [];
  const prof = [[0, 0], [0.5, 0], [0.64, 0.05], [0.63, 0.2], [0.56, 0.45], [0.44, 0.68], [0.3, 0.84], [0.0, 0.9]];
  parts.push(paint(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 24), (p) => (p.y < 0.13 ? '#f6eddc' : '#b9a9de')));
  // hood: a big soft sphere, a tail at the back
  parts.push(paint(new THREE.SphereGeometry(0.4, 20, 14), '#c8bbea', T(0, 1.0, 0).multiply(new THREE.Matrix4().makeScale(1, 1.02, 0.96))));
  parts.push(paint(new THREE.ConeGeometry(0.2, 0.34, 12), '#c8bbea', TR(0, 1.28, -0.12, -0.5)));
  parts.push(paint(new THREE.TorusGeometry(0.265, 0.05, 8, 24), '#f6eddc', T(0, 0.99, 0.355)));
  // mitten hands
  for (const sx of [-1, 1]) {
    parts.push(paint(new THREE.SphereGeometry(0.115, 10, 8), '#4a3f66', T(sx * 0.36, 0.42, 0.44)));
    parts.push(paint(new THREE.CylinderGeometry(0.17, 0.2, 0.2, 10), '#f6eddc', TR(sx * 0.4, 0.5, 0.34, 0.5, 0, sx * -0.35)));
  }
  parts.push(paint(new THREE.TorusGeometry(0.1, 0.018, 5, 16), PAL.gold, TR(0, 0.7, 0.45, 0.35, 0, 0.35)));
  parts.push(paint(new THREE.SphereGeometry(0.045, 8, 6), '#9cc9ee', T(0, 0.7, 0.45)));
  const body = keep(merge(parts));
  const bodyMesh = new THREE.Mesh(body, o.stoneMat);
  bodyMesh.frustumCulled = false;
  // the dark face opening + the eye emblem (small flat discs on the hood front) and the tabard on the cloak front
  const faceMat = keep(o.decorate(new THREE.MeshBasicMaterial({ color: '#3d3456' }), 'mface'));
  const face = new THREE.Mesh(keep(new THREE.CircleGeometry(0.215, 20)), faceMat); face.position.set(0, 0.99, 0.372); face.scale.set(1, 1.06, 1);
  const eyeMat = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(eyeTex()), transparent: true, depthWrite: false }), 'meye'));
  const eye = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.34, 0.34)), eyeMat); eye.position.set(0, 1.0, 0.376);
  const tabMat = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(tabardTex()) }), 'mtab'));
  const tab = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.3, 0.6)), tabMat); tab.position.set(0, 0.36, 0.585); tab.rotation.x = -0.12;
  const inner = new THREE.Group();
  inner.add(bodyMesh, face, eye, tab);
  if (o.outlineMat) { const om = new THREE.Mesh(body, o.outlineMat); om.frustumCulled = false; inner.add(om); } // the brown brush outline (shared material)
  const group = new THREE.Group();
  group.name = 'monban';
  group.add(inner);
  inner.scale.setScalar(0.8);
  group.position.set(o.at.x, 0, o.at.z);
  let yaw = 0;
  const update = (t: number, hero: { x: number; z: number }, dt: number) => {
    // he looks at the hero while the hero is on his entrance side and close; otherwise he looks out toward the entrance (the camera): never his back to the player
    const near = hero.z > o.at.z - 0.4 && Math.hypot(hero.x - o.at.x, hero.z - o.at.z) < 4.5;
    const want = near ? Math.atan2(hero.x - o.at.x, hero.z - o.at.z) : 0.25;
    let d = want - yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    yaw += d * Math.min(1, dt * 3);
    group.rotation.y = yaw;
    const b = Math.sin(t * 1.9);
    inner.position.y = 0.02 + Math.max(0, b) * 0.025;
    inner.scale.set(0.8 * (1 + b * 0.012), 0.8 * (1 - b * 0.02), 0.8 * (1 + b * 0.012));
  };
  return { group, update, headTopY: 1.35 * 0.8, dispose: () => { group.removeFromParent(); for (const d of disposables) d.dispose(); } };
}
