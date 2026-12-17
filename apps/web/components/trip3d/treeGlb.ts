import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export type TreeGlb = { geo: THREE.BufferGeometry; map: THREE.Texture | null };
/** load tree GLBs once: first mesh, world transform baked, centred on x/z, standing on y = 0, scaled to unit height, turned `turn` rad about Y */
export function useTreeGlbs(urls: string[], enabled: boolean, turn = 0): (TreeGlb | null)[] {
  const [parts, setParts] = useState<(TreeGlb | null)[]>([]);
  const key = urls.join('|');
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const got: (TreeGlb | null)[] = urls.map(() => null);
    urls.forEach((u, i) => {
      loader.load(
        u,
        (g) => {
          let mesh: THREE.Mesh | null = null;
          g.scene.updateMatrixWorld(true);
          g.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
          if (!mesh) return;
          const m = mesh as THREE.Mesh;
          const geo = m.geometry.clone();
          geo.applyMatrix4(m.matrixWorld);
          geo.computeBoundingBox();
          const b = geo.boundingBox!;
          const h = Math.max(1e-6, b.max.y - b.min.y);
          geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
          geo.scale(1 / h, 1 / h, 1 / h);
          if (turn) geo.rotateY(turn);
          geo.computeBoundingSphere();
          const map = ((m.material as THREE.MeshStandardMaterial).map ?? null) as THREE.Texture | null;
          if (map) map.colorSpace = THREE.SRGBColorSpace;
          got[i] = { geo, map };
          if (live) setParts(got.slice());
        },
        undefined,
        (e) => console.warn('tree glb failed', u, String(e)),
      );
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return parts;
}
