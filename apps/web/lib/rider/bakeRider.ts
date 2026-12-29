// On-device bake of a rider (animal on its mount) into a small transparent 2D sprite: the same approach as the Meadow friends atlas (MeadowCanvas bakeFriends: a WebGLRenderTarget, a fixed
// 22 deg camera, the scene's hemisphere + sun, transparent clear) and the chat3d avatar snapshots (lib/chat3d/snapshotCache.ts: keyed by spec + pixel size + POSE, LRU + Cache API).
// One bake = one render into a px x px target + one readback; the result is cached under `riderSnapKey` (pose 'ride1'). RIDER.md.
import * as THREE from 'three';
import { snapKey } from '@/lib/chat3d/snapshotCache';
import type { Rider } from './rider';

/** bump when the riding pose / seat / camera of the sprite changes */
export const RIDE_POSE = 'ride1';
export const riderSnapKey = (form: string, animal: string, colour: string, look: string, px: number) => snapKey({ kind: `rider-${form}-${animal}`, color: colour, expr: look, preset: 'q3', px }, RIDE_POSE);

export type BakeEnv = { scene: THREE.Scene; target: THREE.WebGLRenderTarget; cam: THREE.PerspectiveCamera };
/** how the sprite is framed: 'all' = the mount with its wings + the rider (the Jupiter icon), 'rider' = the rider and the top of the mount (a closer face-readable icon) */
export type BakeFit = 'all' | 'rider';
/** a reusable bake environment: lights like the Meadow bake, one target of the largest size (smaller bakes use a viewport of it) */
export function createBakeEnv(renderer: THREE.WebGLRenderer, maxPx = 256, lights: 'lab' | 'meadow' = 'lab'): BakeEnv {
  const scene = new THREE.Scene();
  if (lights === 'meadow') { scene.add(new THREE.HemisphereLight(new THREE.Color('#dfe3ff'), new THREE.Color('#bfe0a0'), 1.55)); const sun = new THREE.DirectionalLight(new THREE.Color('#fff1dc'), 1.65); sun.position.set(-0.55, 1, 0.65); scene.add(sun); } // the Meadow scene's lights (sRGB output pipeline)
  else { scene.add(new THREE.AmbientLight(0xffffff, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(2, 4, 3); scene.add(sun); } // the lab's lights (linear output pipeline), so the sprite looks like the live 3D
  return { scene, target: new THREE.WebGLRenderTarget(maxPx, maxPx, { samples: 4, colorSpace: renderer.outputColorSpace as THREE.ColorSpace }), cam: new THREE.PerspectiveCamera(22, 1, 0.1, 50) };
}
/** render the rider (mount included) at its current pose into a px x px canvas with alpha. Rider + mount are moved into the bake scene for the render and put back. `view`: 'q3' (front three-quarter, like the Meadow friends) or 'front'. */
export function bakeRiderSprite(renderer: THREE.WebGLRenderer, env: BakeEnv, rider: Rider, px: number, view: 'q3' | 'front' = 'q3', fit: BakeFit = 'all'): HTMLCanvasElement {
  const root = rider.mount.root; const parent = root.parent; const pos = root.position.clone(), rot = root.rotation.clone();
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); env.scene.add(root); root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(fit === 'rider' ? rider.animal.root : root); const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
  if (fit === 'rider') c.y -= sz.y * 0.06;
  const r = fit === 'rider' ? Math.max(sz.x, sz.y) * 0.7 : Math.max(sz.x, sz.y) * 0.54; const d = r / Math.tan(THREE.MathUtils.degToRad(11));
  if (view === 'q3') env.cam.position.set(c.x + d * 0.5, c.y + d * 0.28, c.z + d * 0.82); else env.cam.position.set(c.x, c.y + d * 0.12, c.z + d); env.cam.lookAt(c); env.cam.updateMatrixWorld(true);
  const prevT = renderer.getRenderTarget(); const prevClear = renderer.getClearColor(new THREE.Color()); const prevA = renderer.getClearAlpha();
  env.target.viewport.set(0, 0, px, px); env.target.scissor.set(0, 0, px, px); env.target.scissorTest = true;
  renderer.setRenderTarget(env.target); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(env.scene, env.cam);
  const buf = new Uint8Array(px * px * 4); renderer.readRenderTargetPixels(env.target, 0, 0, px, px, buf);
  env.target.scissorTest = false; env.target.viewport.set(0, 0, env.target.width, env.target.height); renderer.setRenderTarget(prevT); renderer.setClearColor(prevClear, prevA);
  if (parent) parent.add(root); else root.removeFromParent(); root.position.copy(pos); root.rotation.copy(rot);
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d')!; const img = g.createImageData(px, px);
  for (let y = 0; y < px; y++) img.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4); g.putImageData(img, 0, 0); return cv;
}
