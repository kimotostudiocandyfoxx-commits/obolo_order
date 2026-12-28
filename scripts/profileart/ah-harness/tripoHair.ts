// P2 (Tripo head-with-hair route), hair extraction by colour: load the raw Tripo GLB of the hair-sheet character, keep the triangles whose baked texture colour is the sheet's brown hair key (hue 8..54, sat > 0.2),
// align them to the animal3d head (yaw so that the face looks +z, uniform scale + offset from the hair's bounding box against `target` = the P1 hull bbox of the same sheet) and show them with their own baked texture. Not shipped.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FIT } from '../../../apps/web/lib/animal3d-hair';
export async function extractTripoHair(url: string, animal: string, o: { yaw?: number; target?: { min: number[]; max: number[] }; dy?: number } = {}): Promise<THREE.Object3D> {
  const gltf = await new GLTFLoader().loadAsync(url); let mesh: THREE.Mesh | null = null; gltf.scene.traverse((m: any) => { if (m.isMesh && !mesh) mesh = m; }); const m = mesh as unknown as THREE.Mesh;
  const mat = m.material as THREE.MeshStandardMaterial; const img = mat.map!.image as CanvasImageSource & { width: number; height: number }; const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const cx = cv.getContext('2d')!; cx.drawImage(img, 0, 0); const data = cx.getImageData(0, 0, cv.width, cv.height).data;
  const g = m.geometry; const pos = g.attributes.position, uv = g.attributes.uv, idx = g.index!;
  // normalise the whole model to 1.0 tall, feet on y = 0, then yaw
  const bb = new THREE.Box3().setFromObject(gltf.scene); const sz = bb.getSize(new THREE.Vector3()); const ctr = bb.getCenter(new THREE.Vector3()); const sc = 1 / sz.y;
  const yaw = ((o.yaw ?? 0) * Math.PI) / 180; const rot = new THREE.Matrix4().makeRotationY(yaw);
  const hue = (r: number, g2: number, b: number) => { const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), d = mx - mn; if (d < 1e-6) return [0, 0, mx]; let h = mx === r ? ((g2 - b) / d) % 6 : mx === g2 ? (b - r) / d + 2 : (r - g2) / d + 4; return [h * 60 < 0 ? h * 60 + 360 : h * 60, d / mx, mx]; };
  const isBrown = (u: number, v: number) => { const x = Math.min(cv.width - 1, Math.max(0, Math.floor(u * cv.width))), y = Math.min(cv.height - 1, Math.max(0, Math.floor((1 - v) * cv.height))); const i = (y * cv.width + x) * 4; const [h, s, vv] = hue(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255); return (h > 350 || h < 62) && s > 0.30 && vv > 0.12 && vv < 0.9 && !(h > 330 && vv > 0.7); };
  const keep: number[] = []; const P: number[] = [], UV: number[] = []; const remap = new Map<number, number>();
  const world = (i: number) => new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m.matrixWorld).sub(new THREE.Vector3(ctr.x, bb.min.y, ctr.z)).multiplyScalar(sc).applyMatrix4(rot);
  m.updateMatrixWorld(true);
  for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); const uu = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, vv = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3; const nb = [a, b, c].filter((vi) => isBrown(uv.getX(vi), uv.getY(vi))).length + (isBrown(uu, vv) ? 1 : 0); if (nb < 2) continue; const w = [a, b, c].map(world); if (w.some((p) => p.y < 0.55)) continue; // hair only around the head
    for (const [vi, wp] of [[a, w[0]], [b, w[1]], [c, w[2]]] as [number, THREE.Vector3][]) { if (!remap.has(vi)) { remap.set(vi, P.length / 3); P.push(wp.x, wp.y, wp.z); UV.push(uv.getX(vi), uv.getY(vi)); } keep.push(remap.get(vi)!); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setIndex(keep); geo.computeVertexNormals(); geo.computeBoundingBox();
  // alignment: uniform scale so the hair is as wide as the P1 hull of the same sheet (target bbox), centred on its x / z, tops equal
  const hb = geo.boundingBox!; const T = o.target; let s = 1; const off = new THREE.Vector3();
  if (T) { s = (T.max[0] - T.min[0]) / (hb.max.x - hb.min.x); off.set((T.max[0] + T.min[0]) / 2 - s * (hb.max.x + hb.min.x) / 2, T.max[1] - s * hb.max.y + (o.dy ?? 0), (T.max[2] + T.min[2]) / 2 - s * (hb.max.z + hb.min.z) / 2); }
  geo.scale(s, s, s); geo.translate(off.x, off.y, off.z);
  { const f = FIT[animal], k = (o as any).inflate ?? 1.1, pa = geo.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < pa.count; i++) pa.setXYZ(i, f.c[0] + (pa.getX(i) - f.c[0]) * k, f.c[1] + (pa.getY(i) - f.c[1]) * k, f.c[2] + (pa.getZ(i) - f.c[2]) * k); pa.needsUpdate = true; geo.computeVertexNormals(); }
  const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; const out = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  (window as any).__tripoInfo = { tris: keep.length / 3, bbox: hb, scale: s, fit: FIT[animal] }; return out;
}
