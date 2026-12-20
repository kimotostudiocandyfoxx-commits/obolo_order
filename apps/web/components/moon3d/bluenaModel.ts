import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BLUENA_GLB, BLUENA_HOLD, BLUENA_SCALE, bluenaBob, bluenaYaw, blendStep, bluenaScale, type BluenaMode } from '@/lib/moon3d/bluena';

/**
 * The new Bluena object: ONE mesh (the GLB, ~1,500 triangles, one 512 px texture), flat unlit, no glow, no shadow. Origin at the base centre.
 *   createBluena({ light }) -> { group, size, holdOffset, tick(dt, mode), ready, dispose }
 *   group      : add it to the scene (the host places group.position at the base and calls tick every frame; tick spins / eases the scale and adds the bob to `inner`)
 *   size       : the carried width in avatar heights (x the host's hero scale for the world size)
 *   holdOffset : where the Bati holds it in the Bati's frame (a TEMPORARY hold in front of the body; the Bati design refines it)
 *   tick(dt, mode): 'carried' = gentle bob + slow spin, small; 'presented' = bigger, slowly rotating (hero lies on the sofa, the projector rises from it)
 * Before the GLB has loaded the group is empty (nothing drawn). `light` = the light mode: a texture capped to 256 px.
 */
export type Bluena = { group: THREE.Group; size: number; holdOffset: THREE.Vector3; tick: (dt: number, mode: BluenaMode) => void; /** 0..1 how far presented (for hosts that blend positions) */ k: () => number; ready: Promise<boolean>; dispose: () => void };

let cache: Promise<THREE.Object3D | null> | null = null;
export function loadBluenaAsset(): Promise<THREE.Object3D | null> {
  cache ??= (async () => {
    try { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); return (await l.loadAsync(BLUENA_GLB)).scene; }
    catch (e) { console.warn('moon3d: bluena.glb failed to load', e); return null; }
  })();
  return cache;
}

export function createBluena(o: { light?: boolean } = {}): Bluena {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const owned: Array<{ dispose: () => void }> = [];
  let k = 0, t = 0;
  const ready = loadBluenaAsset().then((src) => {
    if (!src) return false;
    const obj = src.clone(true);
    obj.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      const old = m.material as THREE.MeshStandardMaterial;
      const map = old.map ? old.map.clone() : null;
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; owned.push(map); }
      const mat = new THREE.MeshBasicMaterial({ map, color: '#ffffff', fog: false });
      owned.push(mat);
      m.material = mat;
      m.castShadow = false; m.receiveShadow = false;
    });
    inner.add(obj);
    return true;
  });
  return {
    group, size: 0.13 * BLUENA_SCALE.carried, holdOffset: new THREE.Vector3(BLUENA_HOLD.x, BLUENA_HOLD.y, BLUENA_HOLD.z),
    k: () => k,
    tick(dt, mode) {
      t += dt;
      k = blendStep(k, mode === 'presented' ? 1 : 0, dt);
      inner.scale.setScalar(bluenaScale(k));
      inner.position.y = bluenaBob(t, k);
      inner.rotation.y = bluenaYaw(t, k);
    },
    ready,
    dispose() { for (const d of owned) d.dispose(); group.removeFromParent(); },
  };
}
