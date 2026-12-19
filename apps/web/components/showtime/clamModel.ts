import * as THREE from 'three';
import { toon } from '@/components/meadow/look';
import { FLAGS, hullMaterial } from '@/components/meadow/extras';
import { brushy, SOFA_INK } from './sofaVariants';

/**
 * Mercury's open-clam sofa as a modelled asset (owner 2026-12-19: "raise the quality"; Tripo allowed): a painted reference
 * (design/style-ac/planetmini/b84: gpt-image, the conch My Island's look) turned into a GLB by Tripo, decimated to about 2.5k triangles
 * with its painted colour map (1024 webp). The procedural clam (shellSeat.ts) shows until the file is in, then this replaces it.
 *   sofa  fitted into the cloud sofa's footprint (x +-2.3, z +-1.1, top ~2.7): solids, seated eye and camera unchanged
 *   seat  the same model, smaller (the cloud seat's footprint)
 * Toon-shaded with the brush detail and the sofa's warm-brown ink hull, like every piece of furniture; no glow.
 * ?clamglb=0 keeps the procedural clam (comparison).
 */
export const CLAM_GLB = '/lab/planet/mercury/clam-sofa.glb';
type Clam = { geo: THREE.BufferGeometry; map: THREE.Texture | null };
let cache: Promise<Clam | null> | null = null;

export const clamGlbOn = () => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('clamglb') !== '0';

/** the model, normalised: centred on x / z, standing on y 0, 1 unit tall, front toward +z (cached; null when it cannot load) */
export function loadClam(): Promise<Clam | null> {
  if (!cache)
    cache = Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')]).then(
      ([{ GLTFLoader }, { MeshoptDecoder }]) =>
        new Promise<Clam | null>((ok) => {
          const gl = new GLTFLoader();
          gl.setMeshoptDecoder(MeshoptDecoder);
          gl.load(
            CLAM_GLB,
            (g) => {
              let mesh: THREE.Mesh | null = null;
              g.scene.updateMatrixWorld(true);
              g.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
              if (!mesh) return ok(null);
              const m0 = mesh as THREE.Mesh;
              // plain floats (meshopt-quantised attributes clamp once transformed)
              const geo = new THREE.BufferGeometry();
              for (const k of ['position', 'normal', 'uv']) {
                const at = m0.geometry.attributes[k] as THREE.BufferAttribute | undefined;
                if (!at) continue;
                const f = new Float32Array(at.count * at.itemSize);
                for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c);
                geo.setAttribute(k, new THREE.BufferAttribute(f, at.itemSize));
              }
              if (m0.geometry.index) geo.setIndex(Array.from(m0.geometry.index.array as ArrayLike<number>));
              geo.applyMatrix4(m0.matrixWorld);
              // the Tripo file faces +x: turn it so the open clam faces +z (the sofa's front, as the cloud sofa)
              geo.rotateY(-Math.PI / 2);
              geo.computeBoundingBox();
              const bb = geo.boundingBox!;
              const h = bb.max.y - bb.min.y;
              geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
              geo.scale(1 / h, 1 / h, 1 / h);
              geo.computeVertexNormals();
              const map = (m0.material as THREE.MeshStandardMaterial).map ?? null;
              if (map) map.colorSpace = THREE.SRGBColorSpace;
              ok({ geo, map });
            },
            undefined,
            () => ok(null),
          );
        }),
    ).catch(() => null);
  return cache;
}

/** the clam fitted to a piece's box: height h, at most w wide and d deep (a gentle widening up to 25 % keeps it sofa-like) */
export function fitClam(src: THREE.BufferGeometry, o: { h: number; w: number; d: number }): THREE.BufferGeometry {
  const g = src.clone();
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const W = bb.max.x - bb.min.x, D = bb.max.z - bb.min.z;
  const s = o.h; // the source is 1 unit tall
  const sx = Math.min(s * 1.25, o.w / W), sz = Math.min(s, o.d / D);
  g.scale(sx, s, sz);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
export const CLAM_SOFA_BOX = { h: 2.7, w: 4.6, d: 2.2 };
export const CLAM_SEAT_BOX = { h: 2.1, w: 2.7, d: 1.9 };

/** the painted, toon-shaded material for the clam (one per use; key keeps the program cache apart) */
export const clamMaterial = (map: THREE.Texture | null, key: string) => brushy(toon({ map, color: 0xffffff }, key), key);
/** the clam mesh + its ink hull, in the world */
export function clamGroup(keep: <T extends { dispose(): void }>(x: T) => T, geo: THREE.BufferGeometry, map: THREE.Texture | null, key = 'clam'): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, keep(clamMaterial(map, key))));
  if (FLAGS.outline) g.add(new THREE.Mesh(geo, keep(hullMaterial(SOFA_INK, key))));
  return g;
}
