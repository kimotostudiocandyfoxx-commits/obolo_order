import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ease } from '@/lib/neptune/shellInput';
import { SHELL_MODEL, splitByPieces } from '@/lib/neptune/shellSplit';
import type { Shell, KeyPos } from './shell';

/**
 * The Tripo seashell console (public/neptune/shell.glb, neptT4) as the console Shell: the ONE mesh of the open clam is turned so the screen faces +z, cut in code into LID and BASE (lib/neptune/shellSplit.ts, SHELL_MODEL measured on the stills) and the lid swings about the
 * hinge barrels (open = the model's own pose, closed = 95 degrees forward over the base). The hinge barrels stay with the base, so the cut is where two separate shells meet anyway (no tearing). Unlit painted material like the buildings.
 * `view: 'front'`: the console is seen from the front and a little above (perspective), not from straight above like the procedural one. Resolves null when the file is missing.
 */
export const SHELL_GLB = { url: '/neptune/shell.glb', width: 3.3 } as const;
export async function createShellGlb(): Promise<(Shell & { view: 'front'; bounds: THREE.Box3 }) | null> {
  let gltf; try { gltf = await new GLTFLoader().loadAsync(SHELL_GLB.url); } catch { return null; }
  let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; }); if (!mesh) return null;
  const src = (mesh as THREE.Mesh).geometry.clone().toNonIndexed(); src.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2)); // the screen faced +x: now +z
  const map = ((mesh as THREE.Mesh).material as THREE.MeshStandardMaterial).map ?? null; if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
  const sp = src.attributes.position.array as Float32Array, su = (src.attributes.uv?.array ?? new Float32Array((sp.length / 3) * 2)) as Float32Array;
  const { lid, base } = splitByPieces(sp, su); // two separate bodies: a clean cut (no rim sliver)
  const H = SHELL_MODEL.hinge; const geo = (a: { pos: Float32Array; uv: Float32Array }, dy: number, dz: number): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); const p = new Float32Array(a.pos); for (let i = 0; i < p.length; i += 3) { p[i + 1] -= dy; p[i + 2] -= dz; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2)); return g; };
  const mat = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
  const root = new THREE.Group(); root.name = 'seashellConsoleGlb'; const S = SHELL_GLB.width / 0.986; root.scale.setScalar(S);
  root.add(new THREE.Mesh(geo(base, 0, 0), mat)); const pivot = new THREE.Group(); pivot.position.set(0, H.y, H.z); pivot.add(new THREE.Mesh(geo(lid, H.y, H.z), mat)); root.add(pivot);
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const sc = SHELL_MODEL.screen; const screenLocal = [P(sc.cx - sc.x, sc.y1, sc.z0 - (sc.y1 - sc.y0) * sc.lean), P(sc.cx + sc.x, sc.y1, sc.z0 - (sc.y1 - sc.y0) * sc.lean), P(sc.cx + sc.x, sc.y0, sc.z0), P(sc.cx - sc.x, sc.y0, sc.z0)]; // screen corners in model space, OPEN pose (lid rest pose)
  const keyY = -0.235;
  const o = { root, view: 'front' as const, bounds: new THREE.Box3(P(-0.5 * S, -0.3 * S, -0.3 * S), P(0.5 * S, 0.5 * S, 0.44 * S)),
    setOpen(t: number) { pivot.rotation.x = (1 - ease(Math.max(0, Math.min(1, t)))) * THREE.MathUtils.degToRad(SHELL_MODEL.closedDeg); },
    screenCorners() { root.updateMatrixWorld(true); const saved = pivot.rotation.x; pivot.rotation.x = 0; root.updateMatrixWorld(true); const out = screenLocal.map((v) => root.localToWorld(v.clone())); pivot.rotation.x = saved; root.updateMatrixWorld(true); return out; },
    keys(): KeyPos[] { root.updateMatrixWorld(true); return SHELL_MODEL.keys.map((k) => ({ id: k.id as KeyPos['id'], p: root.localToWorld(P(k.x, keyY, k.z)), r: k.r * S })); },
    tris: () => (base.pos.length + lid.pos.length) / 9,
    dispose() { root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); mat.dispose(); map?.dispose(); } };
  o.setOpen(0); return o;
}
