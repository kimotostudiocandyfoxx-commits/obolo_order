import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * The three Tripo models of the chosen Venus design (public/venus/*.glb, made from venusZ1 / venusZ2 / venusY1): each is ONE textured mesh (about 3k tris).
 * `loadVenusGlb` returns the mesh geometry + texture normalised for the world: origin at the ground centre of the footprint, +z = the front (the door / the mixer side),
 * size in world units. Materials are unlit (painted look) so the models match the painted ground; tints are per instance for the donut halls.
 */
export type GlbKind = 'donutstage' | 'donutstageLo' | 'donut' | 'donutbooth' | 'cone' | 'shop' | 'puff' | 'macaron' | 'crepe' | 'platform' | 'swirl' | 'speaker' | 'speakerMint' | 'swirlHi' | 'donutLo' | 'shopLo' | 'puffLo' | 'macaronLo' | 'crepeLo' | 'rug' | 'cakestand';
/** target sizes (world units) and the yaw that turns the model's front to +z; measured on the stills (see VENUS-DESIGN-V2.md section 28) */
export const GLB_SPEC: Record<GlbKind, { url: string; height: number; yaw: number }> = {
  /** the painted donut stage (venusT20): 24 wide like the old ring (outer radius 12), low plump; the Lo copy is meshopt 726 tris with a 512 px texture */
  donutstage: { url: '/venus/donutstage.glb', height: 5.75, yaw: -1.15 }, donutstageLo: { url: '/venus/donutstageLo.glb', height: 5.75, yaw: -1.15 },
  donut: { url: '/venus/donut.glb', height: 10.8, yaw: -Math.PI / 2 },
  /** the sweets buildings (venusT7 cone tower = My Hall, T8-T11 = the 4 oshi bases): yaw / height measured on the stills */
  /** the chocolate donut DJ booth of My Hall (venusT12): height 2.8 (the ring is about 2.2 tall plus the arch and flag), the footprint about 6.6 wide like the old booth */
  donutbooth: { url: '/venus/donutbooth.glb', height: 4.2, yaw: -Math.PI / 2 },
  cone: { url: '/venus/cone.glb', height: 11.0, yaw: -Math.PI / 2 },
  shop: { url: '/venus/shop.glb', height: 5.2, yaw: -Math.PI / 2 },
  puff: { url: '/venus/puff.glb', height: 5.6, yaw: -Math.PI / 2 },
  macaron: { url: '/venus/macaron.glb', height: 6.0, yaw: -Math.PI / 2 },
  crepe: { url: '/venus/crepe.glb', height: 4.4, yaw: -Math.PI / 2 },
  /** My Hall's goal-picture pieces (venusT13-T17): the pancake platform (stairs toward +z), a whipped-cream swirl, a macaron speaker on a brass stand, the rug with cushions, a cake stand pair */
  platform: { url: '/venus/platform.glb', height: 4.6, yaw: -Math.PI / 2 },
  swirl: { url: '/venus/swirl.glb', height: 2.8, yaw: -Math.PI / 2 },
  /** the full 2.9k-tri swirl for the two near ones of the start view */
  swirlHi: { url: '/venus/swirlHi.glb', height: 2.8, yaw: -Math.PI / 2 },
  speaker: { url: '/venus/speaker.glb', height: 2.8, yaw: -Math.PI / 2 },
  speakerMint: { url: '/venus/speakerMint.glb', height: 2.8, yaw: -Math.PI / 2 }, /* the speaker with the pink texels hue-shifted to mint */
  /** far LOD of the sweets halls (meshopt, about 1k tris, 512 px texture) */
  donutLo: { url: '/venus/donutLo.glb', height: 10.8, yaw: -Math.PI / 2 }, shopLo: { url: '/venus/shopLo.glb', height: 5.2, yaw: -Math.PI / 2 }, puffLo: { url: '/venus/puffLo.glb', height: 5.6, yaw: -Math.PI / 2 }, macaronLo: { url: '/venus/macaronLo.glb', height: 6.0, yaw: -Math.PI / 2 }, crepeLo: { url: '/venus/crepeLo.glb', height: 4.4, yaw: -Math.PI / 2 },
  rug: { url: '/venus/rug.glb', height: 1.0, yaw: -Math.PI / 2 },
  cakestand: { url: '/venus/cakestand.glb', height: 1.8, yaw: -Math.PI / 2 },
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
export const glbMaterial = (map: THREE.Texture): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ map, color: 0xeadfd6 }) /* a touch of warm grey so the painted whites are not blown out */;

/** an InstancedMesh of one GLB whose pale pixels (low saturation, high luma: icing, cream, macaron filling) take a per-instance tint; `fill` packs the given instances at the front and sets `count` (so only the near ones are drawn) */
export type TintedSet = { mesh: THREE.InstancedMesh; fill(items: readonly { x: number; y: number; z: number; yaw: number; tint: string | null; scale?: number }[]): void; dispose(): void };
export function tintedSet(glb: VenusGlb, capacity: number, name: string, mode: 'pale' | 'glaze' = 'pale'): TintedSet {
  const mat = new THREE.MeshBasicMaterial({ map: glb.map });
  const maskTex = mode === 'glaze' ? new THREE.TextureLoader().load('/venus/donutstageMask.png') : new THREE.Texture(); if (mode === 'glaze') { maskTex.flipY = false; maskTex.colorSpace = THREE.NoColorSpace; }
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = instanceColor;');
    if (mode === 'glaze') { /* the donut stage: only the chocolate GLAZE texels (dark, brown, saturated) take the hall's glaze colour; dough, sprinkles, cream and the cloud bed keep their painted colours; a white tint = the painted chocolate as is */
      sh.uniforms.tMask = { value: maskTex }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;\nuniform sampler2D tMask;').replace('#include <map_fragment>', `#include <map_fragment>
      vec3 outC = diffuseColor.rgb; { vec3 c = diffuseColor.rgb; float lus = dot(pow(max(c, vec3(0.0)), vec3(0.4545)), vec3(0.299, 0.587, 0.114)); /* the glaze mask is BAKED once from the painted base colour (scripts: tmp bake, public/venus/donutstageMask.png): glaze = the dark brown clusters, eroded at the sprinkle edges */
        vec3 cs = pow(max(c, vec3(0.0)), vec3(0.4545)); /* brown slivers the baked mask missed (between the sprinkles): dark brown = chocolate; the dough is lighter, the cherries have no yellow in them */ float mk = max(texture2D(tMask, vMapUv).r, (1.0 - smoothstep(0.55, 0.66, lus)) * smoothstep(0.14, 0.22, cs.r - cs.b) * smoothstep(0.05, 0.1, cs.g - cs.b)); float on = clamp(length(vTint - vec3(1.0)) * 4.0, 0.0, 1.0); vec3 g = vTint * clamp(0.5 + 1.0 * lus, 0.55, 1.5); /* the pastel times the glaze's own light and shade: highlights and drips stay */
        outC = mix(c, g, mk * on); }`).replace('#include <color_fragment>', '#include <color_fragment>\n      diffuseColor.rgb = outC; /* the instance colour is not multiplied over the whole mesh: only the masked glaze takes the tint */');
      return;
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <map_fragment>', `#include <map_fragment>
      { float lu = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); float mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float sat = (mx - mn) / max(mx, 0.001); float pale = smoothstep(0.5, 0.72, lu) * (1.0 - smoothstep(0.16, 0.36, sat));
        vec3 k = mix(vec3(1.0), vTint * 1.18, clamp(length(vTint - vec3(1.0)) * 4.0, 0.0, 1.0)); /* a white tint leaves the painted colours alone (it used to brighten them to pure white) */
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * k, pale) * vec3(0.95, 0.92, 0.9); }`);
  };
  const im = new THREE.InstancedMesh(glb.geometry, mat, capacity); im.name = name; im.frustumCulled = false; im.count = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), p = new THREE.Vector3(), sc = new THREE.Vector3(); const white = new THREE.Color('#ffffff');
  for (let i = 0; i < capacity; i++) im.setColorAt(i, white);
  return {
    mesh: im,
    fill(items) {
      const n = Math.min(capacity, items.length);
      for (let i = 0; i < n; i++) { const a = items[i]; q.setFromEuler(e.set(0, a.yaw, 0)); const k = a.scale ?? 1; m.compose(p.set(a.x, a.y, a.z), q, sc.set(k, k, k)); im.setMatrixAt(i, m); im.setColorAt(i, a.tint ? c.set(a.tint).lerp(white, 0.35) : white); }
      im.count = n; im.visible = n > 0; /* an empty set draws nothing (no draw call) */ im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    },
    dispose() { mat.dispose(); },
  };
}
