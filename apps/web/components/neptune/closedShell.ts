import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SHELL_MODEL, splitByPieces } from '@/lib/neptune/shellSplit';
import { simplifiedGeometry } from './glb';

/**
 * The CLOSED lavender ruffled clam (the chosen K2 top-right design) for the drifting game shells: made from the same Tripo model as the console (public/neptune/shell.glb), the lid swung shut over the base about the hinge (lidAngle 0 = the console's own
 * `setOpen(0)`), welded into ONE mesh, simplified (about 900 triangles) and normalised: 1 unit wide, origin at the middle of its underside, the hinge at the back (-z), the front (where the lid meets the base, the pearl) at +z. Instanced by the world; thumbnails of it (closedShellThumb.ts) are what the shelves and the fan show.
 * Resolves null when the file is missing (the world then keeps the old pearl capsules).
 */
export type ClosedShell = { geometry: THREE.BufferGeometry; map: THREE.Texture | null; size: THREE.Vector3; tris: number };
/** a triangle is kept when its normal points away from the middle of the shell by at least this cosine (-1 keeps everything) */
export const INSIDE_CUT = -0.05;
const cache = new Map<string, Promise<ClosedShell | null>>();
export function loadClosedShell(tris = 900, closeDeg: number = SHELL_MODEL.closedDeg): Promise<ClosedShell | null> {
  const key = `${tris}:${closeDeg}`; return cache.get(key) ?? (() => { const p = (async () => {
    let gltf; try { gltf = await new GLTFLoader().loadAsync('/neptune/shell.glb'); } catch { return null; }
    let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; }); if (!mesh) return null;
    const src = (mesh as THREE.Mesh).geometry.clone().toNonIndexed(); src.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    const map = ((mesh as THREE.Mesh).material as THREE.MeshStandardMaterial).map ?? null; if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
    const sp = src.attributes.position.array as Float32Array, su = (src.attributes.uv?.array ?? new Float32Array((sp.length / 3) * 2)) as Float32Array; const { lid, base } = splitByPieces(sp, su); const H = SHELL_MODEL.hinge;
    // the lid swings shut about the hinge (rotation.x = closedDeg, exactly the console's setOpen(0)); the base stays
    const a = THREE.MathUtils.degToRad(closeDeg), ca = Math.cos(a), sa = Math.sin(a); const lp = new Float32Array(lid.pos);
    for (let i = 0; i < lp.length; i += 3) { const y = lp[i + 1] - H.y, z = lp[i + 2] - H.z; lp[i + 1] = y * ca - z * sa + H.y; lp[i + 2] = y * sa + z * ca + H.z; }
    const all = new Float32Array(base.pos.length + lp.length), allUv = new Float32Array(base.uv.length + lid.uv.length); all.set(base.pos, 0); all.set(lp, base.pos.length); allUv.set(base.uv, 0); allUv.set(lid.uv, base.uv.length);
    // keep only the OUTSIDE of the shut clam: triangles that face away from its middle (the bowl's inside, the screen, the keys and the lid's underside are hidden anyway, and they poke through when the mesh is reduced)
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < all.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], all[i + k]); mx[k] = Math.max(mx[k], all[i + k]); } const cen = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    const keepP: number[] = [], keepU: number[] = [];
    for (let t = 0; t < all.length / 9; t++) { const o = t * 9; const ax = all[o + 3] - all[o], ay = all[o + 4] - all[o + 1], az = all[o + 5] - all[o + 2], bx = all[o + 6] - all[o], by = all[o + 7] - all[o + 1], bz = all[o + 8] - all[o + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const cx = (all[o] + all[o + 3] + all[o + 6]) / 3 - cen[0], cy = (all[o + 1] + all[o + 4] + all[o + 7]) / 3 - cen[1], cz = (all[o + 2] + all[o + 5] + all[o + 8]) / 3 - cen[2], cl = Math.hypot(cx, cy, cz) || 1;
      if ((nx * cx + ny * cy + nz * cz) / cl > INSIDE_CUT) { for (let k = 0; k < 9; k++) keepP.push(all[o + k]); for (let k = 0; k < 6; k++) keepU.push(allUv[t * 6 + k]); } }
    const pos = new Float32Array(keepP), uv = new Float32Array(keepU);
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.computeBoundingBox(); const b = g.boundingBox!; const w = b.max.x - b.min.x; const s = 1 / w; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(s, s, s);
    g = simplifiedGeometry(g, tris); g.computeBoundingBox(); const size = new THREE.Vector3(); g.boundingBox!.getSize(size);
    return { geometry: g, map, size, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 };
  })(); cache.set(key, p); return p; })();
}
