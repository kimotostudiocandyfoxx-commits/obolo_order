// Offline QA harness for the human 3D spike (esbuild bundle -> page.html, driven by playwright, software GL). Not shipped.
// window.__h3d.show(spec, yawDeg, { y, dist, fov, x }) renders; window.__h3d.info() = draw calls / triangles / textures.
import * as THREE from 'three';
import { setHsMode } from '../../../apps/web/lib/human3d/styleMatch';
import { loadHuman3d, type HumanSpec } from '../../../apps/web/lib/human3d/loadHuman';
const q = new URLSearchParams(location.search);
const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(+(q.get('dsf') ?? 1)); renderer.setSize(W, H); document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#f3ecd9');
const cam = new THREE.PerspectiveCamera(+(q.get('fov') ?? 22), W / H, 0.05, 50);
// orthographic front camera of the 2D art frame (1024 x 1536 canvas: x = (X - 508) / 1270.5, y = (1449 - Y) / 1294), for the 3D-vs-2D parity numbers
const ortho = new THREE.OrthographicCamera(-508 / 1270.5, (1024 - 508) / 1270.5, 1449 / 1294, (1449 - 1536) / 1294, 0.1, 20); ortho.position.set(0, 0, 5);
const human = await loadHuman3d(q.get('base') ?? 'human3d'); scene.add(human.root);
// UV-space dump: the human material on a full-screen quad whose uv = the pixel (1024 x 1024 canvas): the output is the recoloured albedo atlas texel by texel (for the 3D-vs-2D region parity)
const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), human.material); const ocam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 2); ocam.position.z = 1;
{ const g = quad.geometry as THREE.PlaneGeometry, uv = g.attributes.uv, pp = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) + 0.5, 0.5 - pp.getY(i)); }
(window as unknown as { __h3d: unknown }).__h3d = {
  ready: true, hs: (m: string) => setHsMode(m),
  async uvdump(spec: HumanSpec) { await human.setSpec(spec); const sc = new THREE.Scene(); sc.add(quad); renderer.render(sc, ocam); },
  async show(spec: HumanSpec, yawDeg: number, o: { y?: number; dist?: number; fov?: number; x?: number; ortho?: boolean; span?: number } = {}) {
    await human.setSpec(spec); human.root.rotation.y = (yawDeg * Math.PI) / 180;
    if (o.ortho) { scene.background = new THREE.Color('#ff00ff'); human.root.rotation.y = 0; renderer.render(scene, ortho); scene.background = new THREE.Color(q.get('bg') ?? '#f3ecd9'); return; }
    cam.fov = o.fov ?? +(q.get('fov') ?? 22); cam.aspect = W / H; cam.updateProjectionMatrix();
    const bw = 0.5, span = o.span ?? 1.1, t = Math.tan((cam.fov * Math.PI) / 360), d = o.dist ?? Math.max(0.5 * span / t, (bw / 2) * 1.12 / (t * (W / H)) * (o.span ? 0.55 : 1));
    cam.position.set(o.x ?? 0, o.y ?? 0.52, d); cam.lookAt(o.x ?? 0, o.y ?? 0.52, 0); renderer.render(scene, cam);
  },
  /** head cross-section widths of the base mesh (after the contour warp): for each height the max |x| and the max z of the front half, slice +-0.004 */
  profile(ys: number[]) { let m: THREE.Mesh | null = null; human.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !m && (o as THREE.Mesh).geometry.attributes.position.count > 5000) m = o as THREE.Mesh; }); const pos = m!.geometry.attributes.position; return ys.map((y0) => { let mx = 0, mz = -9, mn = 9; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (Math.abs(y - y0) < 0.004) { mx = Math.max(mx, Math.abs(pos.getX(i))); mz = Math.max(mz, pos.getZ(i)); mn = Math.min(mn, pos.getZ(i)); } } return [y0, +mx.toFixed(4), +mz.toFixed(4), +mn.toFixed(4)]; }); },
  info: () => ({ draws: renderer.info.render.calls, tris: renderer.info.render.triangles, tex: renderer.info.memory.textures, ...human.stats() }),
};
