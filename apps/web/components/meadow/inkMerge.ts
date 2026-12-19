import * as THREE from 'three';

/**
 * One draw for a mesh and its ink outline (owner 12/19: the plaza under 50 draws, no visual change).
 *
 * The ink outline has been a second mesh: the same geometry drawn back faces only (BackSide), pushed out along the normal (or scaled up),
 * in a flat brown. The same picture comes out of ONE draw: the geometry twice, the second copy with its winding reversed (so its back
 * faces are its front faces under the source's FrontSide culling) and an `aInk` = 1 attribute; the source material's shader pushes those
 * vertices out and paints them the flat ink colour. Depth, fog, tone mapping and the fade alpha are the same as the separate hull's.
 *
 * ?inkmerge=0 keeps the separate hull meshes.
 */
export const INK_MERGE = typeof window === 'undefined' || new URLSearchParams(window.location.search).get('inkmerge') !== '0';

/** the geometry twice: the source, then a reversed-winding copy with aInk = 1 (instanced attributes are shared, not doubled) */
export function inkTwin(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.attributes.position;
  const n = pos.count;
  const out = new THREE.BufferGeometry();
  for (const [name, a0] of Object.entries(g.attributes)) {
    if ((a0 as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) {
      out.setAttribute(name, a0);
      continue;
    }
    const a = a0 as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
    const s = a.itemSize;
    const Ctor = 'isInterleavedBufferAttribute' in a ? Float32Array : (a.array.constructor as Float32ArrayConstructor);
    const arr = new Ctor(n * 2 * s);
    for (let i = 0; i < n; i++) for (let k = 0; k < s; k++) arr[i * s + k] = arr[(i + n) * s + k] = a.getComponent(i, k);
    out.setAttribute(name, new THREE.BufferAttribute(arr, s, a.normalized));
  }
  const ink = new Float32Array(n * 2);
  ink.fill(1, n);
  out.setAttribute('aInk', new THREE.BufferAttribute(ink, 1));
  const src = g.index;
  const m = src ? src.count : n;
  const idx = new Uint32Array(m * 2);
  for (let i = 0; i < m; i++) idx[i] = src ? src.getX(i) : i;
  for (let t = 0; t < m; t += 3) {
    idx[m + t] = idx[t] + n;
    idx[m + t + 1] = idx[t + 2] + n;
    idx[m + t + 2] = idx[t + 1] + n;
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  if (!g.boundingBox) g.computeBoundingBox();
  if (!g.boundingSphere) g.computeBoundingSphere();
  out.boundingBox = g.boundingBox!.clone();
  out.boundingSphere = g.boundingSphere!.clone();
  out.userData = { ...g.userData, inkTwin: true };
  return out;
}

/** a zero aInk for a geometry that shares a patched material without an ink twin (a missing attribute would read whatever was last set) */
export function noInk(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.attributes.aInk) g.setAttribute('aInk', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  return g;
}

export type InkOpts = {
  /** push along the normal (object units), as the hull materials do */
  push?: number;
  /** the meadow hull's slight width wobble (hullMaterial) */
  wobble?: boolean;
  /** a uniform scale about the mesh origin (the code hands' ink: a 1.12x copy) */
  scale?: number;
  /** the ink colour (a THREE.Color is taken as is, i.e. linear) */
  color: THREE.ColorRepresentation;
};

/** patch a FrontSide material so the aInk = 1 half of an inkTwin geometry draws as the ink outline; null when it cannot (DoubleSide / BackSide) */
export function withInk<M extends THREE.Material>(m: M, o: InkOpts): M | null {
  if (m.side !== THREE.FrontSide) return null;
  const push = o.push ?? 0, scale = o.scale ?? 1;
  const col = { value: o.color instanceof THREE.Color ? o.color.clone() : new THREE.Color(o.color) };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uInkC = col;
    const wob = o.wobble ? ' * (0.85 + 0.15 * sin(position.x * 11.0 + position.y * 5.0) * sin(position.z * 9.0 - position.y * 7.0))' : '';
    sh.vertexShader = 'attribute float aInk;\nvarying float vInk;\n' + sh.vertexShader.replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
  vInk = aInk;
  if (aInk > 0.5) {
    ${push ? `transformed += normalize(normal) * ${push.toFixed(4)}${wob};` : ''}
    ${scale !== 1 ? `transformed *= ${scale.toFixed(4)};` : ''}
  }`,
    );
    sh.fragmentShader = 'uniform vec3 uInkC;\nvarying float vInk;\n' + sh.fragmentShader
      .replace('#include <alphatest_fragment>', 'if (vInk > 0.5) diffuseColor.a = 1.0;\n#include <alphatest_fragment>');
    // the last opaque_fragment (a painted 2-tone may have wrapped its own code around the first)
    const at = sh.fragmentShader.lastIndexOf('#include <opaque_fragment>');
    if (at >= 0) sh.fragmentShader = sh.fragmentShader.slice(0, at) + 'if (vInk > 0.5) { outgoingLight = uInkC; diffuseColor.a = 1.0; }\n' + sh.fragmentShader.slice(at);
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + `ink${push}|${scale}|${o.wobble ? 1 : 0}`;
  m.needsUpdate = true;
  return m;
}

/**
 * After the fact, for a built model (the plaza's player): every ink mesh (a BackSide MeshBasicMaterial sharing its sibling's geometry and
 * placement, pushed by `material.userData.inkPush` and / or scaled) folds into that sibling. The sibling's material is cloned (it may be
 * shared with models that keep their ink apart). Skinned and two-sided meshes are left as they are. Returns the draws saved.
 */
export function mergeInkPairs(root: THREE.Object3D, keep: <T extends { dispose(): void }>(x: T) => T): number {
  const pairs: [THREE.Mesh, THREE.Mesh][] = [];
  root.traverse((o) => {
    const k = o as THREE.Mesh;
    const km = k.material as THREE.MeshBasicMaterial;
    if (!k.isMesh || Array.isArray(km) || !km.isMeshBasicMaterial || km.side !== THREE.BackSide || km.userData.inkPush == null || !k.parent) return;
    const s = k.parent.children.find((c) => {
      const m = c as THREE.Mesh;
      return c !== k && m.isMesh && m.geometry === k.geometry && !(m as THREE.SkinnedMesh).isSkinnedMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material) && (m.material as THREE.Material).side === THREE.FrontSide;
    }) as THREE.Mesh | undefined;
    if (!s || !s.position.equals(k.position) || !s.quaternion.equals(k.quaternion)) return;
    const f = k.scale.x / s.scale.x;
    if (Math.abs(k.scale.y / s.scale.y - f) > 1e-6 || Math.abs(k.scale.z / s.scale.z - f) > 1e-6 || k.visible !== s.visible) return;
    pairs.push([s, k]);
  });
  for (const [s, k] of pairs) {
    const m0 = s.material as THREE.Material;
    const m = m0.clone();
    m.onBeforeCompile = m0.onBeforeCompile;
    m.customProgramCacheKey = m0.customProgramCacheKey;
    const km = k.material as THREE.MeshBasicMaterial;
    if (!withInk(m, { push: km.userData.inkPush as number, scale: k.scale.x / s.scale.x, color: km.color.clone() })) continue;
    s.geometry = keep(inkTwin(s.geometry));
    s.material = keep(m);
    k.removeFromParent();
  }
  return pairs.length;
}
