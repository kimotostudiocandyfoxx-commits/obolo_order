// harness: calibrate the ω mouth of dog / cat / human (offline). window.__calib() -> JSON
import * as THREE from 'three';
import { loadAnimal3d } from '../../apps/web/lib/animal3d/loadAnimal';
import { loadHuman3d } from '../../apps/web/lib/human3d/loadHuman';
import { calibrateMouth } from '../../apps/web/lib/chat3d/mouthCalib';

const imgData = (tex: THREE.Texture) => { const im = tex.image as CanvasImageSource & { width: number; height: number }; const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
const firstMesh = (root: THREE.Object3D) => { let m: THREE.Mesh | null = null; root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !m) m = o as THREE.Mesh; }); return m as unknown as THREE.Mesh; };
(window as unknown as { __calib: unknown }).__calib = async (what: string, opts: Record<string, number> = {}) => {
  if (what === 'human') {
    const h = await loadHuman3d('human3d'); await h.setSpec({ skin: 3, hair: null, beard: null, cover: null, ears: null, contour: (opts.contour as unknown as 'round') ?? 'round', color: 'sakura', look: null });
    const mesh = firstMesh(h.root); const map = imgData(h.material.uniforms.uMap.value as THREE.Texture); const thr = opts.thr ?? 95; const ink = (r: number, g: number, b: number) => r + g + b < thr * 3 && r < 140;
    return { dbg: (() => { const r = calibrateMouth(mesh, map, ink, opts); return [r, (globalThis as any).__dbg]; })(), bbox: [] };
  }
  const a = await loadAnimal3d(what as 'dog', 'animal3d'); const mesh = firstMesh(a.root); const map = imgData(a.material.uniforms.uMap.value as THREE.Texture);
  const thr = opts.thr ?? 95; const ink = (r: number, g: number, b: number) => r + g + b < thr * 3 && r < 140;
  return { dbg: (() => { const r = calibrateMouth(mesh, map, ink, opts); return [r, (globalThis as any).__dbg]; })(), bbox: (() => { const b = new THREE.Box3().setFromObject(a.root); return [b.min.toArray(), b.max.toArray()]; })() };
};
(window as unknown as { __ready: boolean }).__ready = true;
(window as unknown as { __uvgrid: unknown }).__uvgrid = async (what: string, cx: number, cy: number, r: number) => {
  const a = await loadAnimal3d(what as 'dog', 'animal3d'); const mesh = firstMesh(a.root); mesh.updateMatrixWorld(true); const rc = new THREE.Raycaster(); const out: string[] = [];
  for (let j = 4; j >= -4; j--) { let row = ''; for (let i = -4; i <= 4; i++) { rc.set(new THREE.Vector3(cx + (i / 4) * r, cy + (j / 4) * r, 3), new THREE.Vector3(0, 0, -1)); const h = rc.intersectObject(mesh); row += h.length ? `(${h[0].uv!.x.toFixed(3)},${h[0].uv!.y.toFixed(3)}) ` : '(--) '; } out.push(row); }
  return out.join('\n');
};
