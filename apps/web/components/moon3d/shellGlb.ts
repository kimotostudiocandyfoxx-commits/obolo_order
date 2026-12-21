import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The modelled summon-pad shell (?pad=9; Tripo multiview of the owner's concept s3, post-processed by scripts/moonassets/summon-shell-process.mjs): /lab/moon/summon_shell.glb,
 * about 1.9k triangles, one graded texture, vertex colours for the warm rim. Two nodes: 'bowl' and 'lid' (origin on the hinge line). They are merged here into ONE geometry with a
 * per-vertex aLid flag, so the pad keeps its single stone draw and swings the lid in the vertex shader (SummonPad.tsx), exactly like the procedural shells.
 */
export const SHELL_URL = '/lab/moon/summon_shell.glb';
export type ShellData = {
  geo: THREE.BufferGeometry;
  map: THREE.Texture;
  /** the hinge line (y, z) in the model's units (the bowl is 2.3 wide) */
  hingeY: number; hingeZ: number;
  /** the angle (rad) the lid is MODELLED at, measured from flat-shut: rotate the lid by +thetaM to shut it */
  thetaM: number;
  /** the bowl's floor height under the middle (the feet stand here) and the rim height */
  floorY: number; rimY: number;
  tris: number;
};
let cache: Promise<ShellData | null> | null = null;
export function loadShellGlb(): Promise<ShellData | null> {
  cache ??= (async () => {
    try {
      const l = new GLTFLoader();
      l.setMeshoptDecoder(MeshoptDecoder);
      const g = await l.loadAsync(SHELL_URL);
      const ex = (g.scenes[0]?.userData ?? {}) as { hinge?: number[]; lidAngle?: number; floorY?: number; rimY?: number; tris?: number };
      const parts: THREE.BufferGeometry[] = [];
      let map: THREE.Texture | null = null;
      for (const name of ['bowl', 'lid']) {
        const n = g.scene.getObjectByName(name) as THREE.Mesh | undefined;
        if (!n?.isMesh) throw new Error(`summon_shell.glb has no '${name}' mesh`);
        // the file is meshopt-quantized (integer attributes): rebuild plain float attributes so the lid can be moved back to model space and the parts merged
        const src = n.geometry, geo = new THREE.BufferGeometry();
        for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) {
          const a = src.attributes[k];
          if (!a) throw new Error(`no ${k}`);
          const f = new Float32Array(a.count * size);
          for (let i = 0; i < a.count; i++) { f[i * size] = a.getX(i); f[i * size + 1] = a.getY(i); if (size > 2) f[i * size + 2] = a.getZ(i); }
          geo.setAttribute(k, new THREE.BufferAttribute(f, size));
        }
        if (!src.index) throw new Error('not indexed');
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(Array.from(src.index.array)), 1));
        // back to model space: the quantizer's own scale / translation on the node and (the lid) the hinge offset; the shader then swings the lid about the hinge
        n.updateMatrix(); geo.applyMatrix4(n.matrix);
        geo.setAttribute('aLid', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(name === 'lid' ? 1 : 0), 1));
        parts.push(geo);
        map ??= ((n.material as THREE.MeshStandardMaterial).map ?? null);
      }
      if (!map) throw new Error('no texture');
      map.colorSpace = THREE.SRGBColorSpace;
      const geo = mergeGeometries(parts, false);
      if (!geo) throw new Error('merge failed');
      parts.forEach((p) => p.dispose());
      const hinge = ex.hinge ?? [0, 0.6, -0.95];
      return { geo, map, hingeY: hinge[1], hingeZ: hinge[2], thetaM: ex.lidAngle ?? 1.45, floorY: ex.floorY ?? 0.32, rimY: ex.rimY ?? 0.645, tris: ex.tris ?? 0 };
    } catch (e) { console.warn('moon3d: summon_shell.glb failed, using the procedural clam (pad 8)', e); return null; }
  })();
  return cache;
}
