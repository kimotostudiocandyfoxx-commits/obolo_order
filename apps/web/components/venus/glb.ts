import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * The three Tripo models of the chosen Venus design (public/venus/*.glb, made from venusZ1 / venusZ2 / venusY1): each is ONE textured mesh (about 3k tris).
 * `loadVenusGlb` returns the mesh geometry + texture normalised for the world: origin at the ground centre of the footprint, +z = the front (the door / the mixer side),
 * size in world units. Materials are unlit (painted look) so the models match the painted ground; tints are per instance for the donut halls.
 */
export type GlbKind = 'house' | 'booth' | 'donut';
/** target sizes (world units) and the yaw that turns the model's front to +z; measured on the stills (see VENUS-DESIGN-V2.md section 28) */
export const GLB_SPEC: Record<GlbKind, { url: string; height: number; yaw: number }> = {
  house: { url: '/venus/house.glb', height: 7.2, yaw: -Math.PI / 2 },
  booth: { url: '/venus/booth.glb', height: 3.2, yaw: -Math.PI / 2 },
  donut: { url: '/venus/donut.glb', height: 10.8, yaw: -Math.PI / 2 },
};
export type VenusGlb = { geometry: THREE.BufferGeometry; map: THREE.Texture; size: THREE.Vector3; tris: number };
const cache = new Map<GlbKind, Promise<VenusGlb>>();
export function loadVenusGlb(kind: GlbKind): Promise<VenusGlb> {
  const hit = cache.get(kind); if (hit) return hit;
  const spec = { ...GLB_SPEC[kind] }; if (typeof window !== 'undefined') { const q = new URLSearchParams(window.location.search).get('glbyaw'); /* QA: ?glbyaw=house:1.57,booth:3.14 */ for (const part of (q ?? '').split(',')) { const [k, v] = part.split(':'); if (k === kind && Number.isFinite(+v)) spec.yaw = +v; } }
  const p = new Promise<VenusGlb>((resolve, reject) => {
    new GLTFLoader().load(spec.url, (gltf) => {
      let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; });
      if (!mesh) { reject(new Error('no mesh in ' + spec.url)); return; }
      const m = mesh as THREE.Mesh; const src = m.geometry; const g = src.clone();
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(spec.yaw));
      g.computeBoundingBox(); const b = g.boundingBox!; const s = spec.height / (b.max.y - b.min.y);
      g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(s, s, s); g.computeBoundingBox();
      const mat = m.material as THREE.MeshStandardMaterial; const map = mat.map ?? new THREE.Texture(); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
      const size = new THREE.Vector3(); g.boundingBox!.getSize(size);
      resolve({ geometry: g, map, size, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 });
    }, undefined, reject);
  });
  cache.set(kind, p); return p;
}
export const glbMaterial = (map: THREE.Texture): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ map });

/** the donut halls: one InstancedMesh, the pale icing (low saturation, high luma) takes the hall's tint, the dough and the brass keep their colours */
export function donutHalls(glb: VenusGlb, at: readonly { x: number; y: number; z: number; hex: string; yaw: number }[]): THREE.InstancedMesh {
  const mat = new THREE.MeshBasicMaterial({ map: glb.map });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = instanceColor;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <map_fragment>', `#include <map_fragment>
      { float lu = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); float mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float sat = (mx - mn) / max(mx, 0.001); float icing = smoothstep(0.55, 0.75, lu) * (1.0 - smoothstep(0.16, 0.34, sat));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vTint * 1.18, icing); }`);
  };
  const im = new THREE.InstancedMesh(glb.geometry, mat, at.length); im.name = 'donutHalls'; im.frustumCulled = false;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  at.forEach((a, i) => { q.setFromEuler(e.set(0, a.yaw, 0)); m.compose(new THREE.Vector3(a.x, a.y, a.z), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m); im.setColorAt(i, new THREE.Color(a.hex).lerp(new THREE.Color('#ffffff'), 0.35)); });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; return im;
}
