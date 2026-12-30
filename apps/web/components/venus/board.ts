import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRider, type Rider } from '@/lib/rider/rider';
import { createTrikeMount } from '@/lib/rider/trikeMount';
import { loadTrike, type Trike } from '@/lib/saturn/trike';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { RIDER_H } from '@/lib/venus/config';
import { attachGlasses } from '@/lib/rider/glasses';

/**
 * The CLOUD SKATEBOARD: the EXISTING Bati (the Saturn trike body, public/saturn/trike-body.glb, the same chubby Bati with its face) turned into a Venus cloud version: no wheels, no horn, no wings;
 * recoloured toward cream, standing in a deck of cloud puffs. The user's CURRENT animal is layered on top by the existing rider code (lib/rider createRider + trikeMount, the same as Saturn / Jupiter):
 * the animal is the user's profile animal, drawn RIDER_H tall. (The standing board stance needs its own pose lab; until then the animal sits on the Bati as on Saturn.)
 * The Bati stays as a companion while the animal is on foot (`setRidden(false)`: the rider is hidden, the Bati shrinks and trails); GLASSES_TUNE / Bati glasses are not mounted yet (listed in the report).
 */
export type CloudBoard = {
  root: THREE.Group; rider: Rider | null; ready: Promise<boolean>; kind(): 'glb' | 'placeholder' | 'loading';
  /** the animal is on the board (rider shown, full size) or on foot (rider hidden, the Bati a smaller companion) */
  hasGlasses(): boolean; setRidden(on: boolean, k: number): void; lean(rad: number): void;
  update(dt: number, speed: number): void; tris(): number; dispose(): void;
};
const glassesOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glasses') !== '0';
const cloudMaterial = (m: THREE.Material): void => {
  const mat = m as THREE.MeshLambertMaterial; if (!mat.isMeshLambertMaterial) return;
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float cl = dot(diffuseColor.rgb, vec3(0.333)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.90) * (0.62 + 0.55 * cl), 0.62);'); };
  mat.needsUpdate = true;
};
function puffDeck(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = []; const col = (g: THREE.BufferGeometry, hex: string) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const add = (x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: string) => { const g = new THREE.SphereGeometry(1, 12, 8).toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal'); col(g, hex); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz))); parts.push(g); };
  add(0, 0.02, 0.02, 0.52, 0.13, 0.78, '#fff7ec'); add(0.34, 0.06, -0.15, 0.22, 0.14, 0.26, '#fff0e0'); add(-0.34, 0.06, -0.15, 0.22, 0.14, 0.26, '#fff0e0'); add(0.28, 0.06, 0.4, 0.2, 0.12, 0.22, '#fdeadb'); add(-0.28, 0.06, 0.4, 0.2, 0.12, 0.22, '#fdeadb'); add(0, 0.02, -0.6, 0.3, 0.1, 0.22, '#f9ddc9'); add(0, 0.05, 0.62, 0.18, 0.12, 0.2, '#fff7ec'); // the curl at the nose
  const g = mergeGeometries(parts, false)!; g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.name = 'cloudDeck'; return m;
}
export function loadCloudBoard(animal: ProfileAnimalId, colour: MemberColorId, look: LookId | null, noRider = false): CloudBoard {
  const root = new THREE.Group(); root.name = 'cloudBoard'; const lean = new THREE.Group(); root.add(lean); lean.scale.setScalar(RIDER_H);
  let kind: 'glb' | 'placeholder' | 'loading' = 'loading'; let trike: Trike | null = null; let deck: THREE.Mesh | null = null; let glasses: THREE.Group | null = null;
  const o: CloudBoard = {
    root, rider: null, ready: Promise.resolve(false), kind: () => kind,
    setRidden(on, kk) { if (o.rider) o.rider.group.visible = on; lean.scale.setScalar(RIDER_H * (on ? 1 : 0.55 + 0.45 * kk)); },
    lean(rad) { lean.rotation.z = rad; },
    update(dt, speed) { trike?.update(dt, speed); o.rider?.update(dt); },
    hasGlasses: () => !!glasses,
    tris() { let n = 0; root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return Math.round(n); },
    dispose() { o.rider?.dispose(); trike?.dispose(); deck?.geometry.dispose(); (deck?.material as THREE.Material | undefined)?.dispose(); },
  };
  o.ready = (async () => {
    try {
      trike = await loadTrike(undefined, { parts: false }); lean.add(trike.root); cloudMaterial(trike.body.material as THREE.Material); deck = puffDeck(); trike.root.add(deck); kind = 'glb';
      if (glassesOn()) glasses = attachGlasses(trike.root, 'trike', {}, [trike.body]); // the Bati's sunglasses (GLASSES_TUNE 'trike', the Saturn Bati fit); ?glasses=0 turns them off
    } catch (e) { console.warn('venus: the Bati GLB could not be loaded', e); kind = 'placeholder'; return false; }
    if (noRider) return false;
    try { const mount = createTrikeMount(trike); o.rider = await createRider(animal, colour, look, mount, {}); return true; } catch (e) { console.warn('venus: the rider could not be loaded', e); return false; }
  })();
  return o;
}
