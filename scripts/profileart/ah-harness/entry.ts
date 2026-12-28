// Offline QA harness for the animal hair prototype (esbuild bundle -> page.html; driven by playwright). Not shipped.
// Query: base (asset dir), animal, w, h, dsf, bg.   window.__ah.show({ colour, yaw, dist, y, x, fov, hair: { id, colour }, ortho }) renders one frame.
import * as THREE from 'three';
import { loadAnimal3d } from '../../../apps/web/lib/animal3d/loadAnimal';
import { buildHair, HAIR_STYLES, HAIR_COLOURS, FIT } from '../../../apps/web/lib/animal3d-hair';
import { extractTripoHair } from './tripoHair';
import { createHullHair, applySheetToGeometry } from '../../../apps/web/lib/animal3d-hair/hullHair';
import { createKazariSet } from '../../../apps/web/lib/animal3d-hair/kazari';

(HAIR_COLOURS as any).__qa = { shade: [0, 0.75, 0], base: [0, 1, 0], light: [0, 1, 0], tie: [0, 1, 0] }; // QA: flat green hair for the visibility pass
const q = new URLSearchParams(location.search);
const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(+(q.get('dsf') ?? 1)); renderer.setSize(W, H); document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#f3ecd9');
const cam = new THREE.PerspectiveCamera(22, W / H, 0.05, 50);
const animal = q.get('animal')! as any; const base = q.get('base') ?? 'data';
const a = await loadAnimal3d(animal, base);
const group = new THREE.Group(); group.add(a.root); scene.add(group);
(window as any).__dpr = +(q.get('dsf') ?? 1);
const bb = new THREE.Box3().setFromObject(a.root); const bbW = bb.max.x - bb.min.x;
const fitDist = (fov: number, aspect: number) => { const t = Math.tan((fov * Math.PI) / 360); return Math.max((0.5 * 1.1) / t, ((bbW / 2) * 1.12) / (t * aspect)); };
let hairObj: THREE.Object3D | null = null; let hairKey = '';
const hullCache: Record<string, any> = {};
async function setHair(h: any) {
  const key = JSON.stringify(h ?? null); if (key === hairKey) return; hairKey = key;
  if (hairObj) { group.remove(hairObj); hairObj.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); hairObj = null; }
  if (!h) return;
  if (h.id === '__ellipsoid') { const f = FIT[animal]; const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial({ color: 0x00aa55, wireframe: true })); m.position.set(...f.c); m.scale.set(...f.r); hairObj = m; }
  else if (h.hybrid) { const base0 = buildHair(animal, h.hybrid.id, 'chestnut', { dpr: 1 }); hairObj = await applySheetToGeometry(base0.geometry, animal, h.hybrid.hull, h.colour ?? 'chestnut', base, { dpr: +(q.get('dsf') ?? 1), ...(h.opts ?? {}) }); }
  else if (h.kset) { hairObj = await createKazariSet(animal, h.kset, base, { dpr: +(q.get('dsf') ?? 1) }); }   // round 4: cap + hair sets (V1 over / under, V2 set)
  else if (h.tripo) { hairObj = await extractTripoHair(h.tripo, animal, h.opts ?? {}); }
  else if (h.hull) { hairObj = await createHullHair(animal, h.hull, h.colour ?? 'chestnut', base, { dpr: +(q.get('dsf') ?? 1), ...(h.opts ?? {}) }); }
  else hairObj = buildHair(animal, h.id, h.colour ?? 'chestnut', { dpr: +(q.get('dsf') ?? 1), ...(h.opts ?? {}) });
  if (hairObj) group.add(hairObj);
}
(window as any).__ah = {
  ready: true, styles: HAIR_STYLES.map((s: any) => s.id), colours: Object.keys(HAIR_COLOURS), fit: FIT[animal],
  async show(o: any = {}) {
    await a.setStyle(o.colour ?? 'sakura', 'normal'); await setHair(o.hair ?? null);
    group.rotation.y = ((o.yaw ?? 0) * Math.PI) / 180;
    a.root.visible = o.only !== 'hair'; if (hairObj) hairObj.visible = o.only !== 'animal'; // QA passes (hair-only / animal-only masks)
    const ortho = o.ortho as { s: number; cx: number; gy: number } | undefined; // sheet view: orthographic, s px per unit, cx = view-local column of model x = 0, gy = ground row (the canvas is one 512 px wide view)
    if (ortho) {
      const oc = new THREE.OrthographicCamera(-W / 2 / ortho.s, W / 2 / ortho.s, H / 2 / ortho.s, -H / 2 / ortho.s, 0.01, 20);
      oc.position.set((W / 2 - ortho.cx) / ortho.s, (ortho.gy - H / 2) / ortho.s, 5); oc.lookAt(oc.position.x, oc.position.y, 0); renderer.render(scene, oc); return renderer.info.render;
    }
    cam.fov = o.fov ?? 22; cam.aspect = W / H; cam.updateProjectionMatrix();
    const d = o.dist ?? fitDist(cam.fov, W / H); const y = o.y ?? 0.52, x = o.x ?? 0; cam.position.set(x, y, d); cam.lookAt(x, y, 0);
    renderer.render(scene, cam);
    // QA: screen position (px) + radius of the animal's ear roots (the gates ignore the ring of fur round an ear root)
    group.updateMatrixWorld(true); const f = FIT[animal]; (window as any).__ah.lastEars = f.ears.map((e: any) => { const az = (e.az * Math.PI) / 180, el = (e.el * Math.PI) / 180; const v = new THREE.Vector3(f.c[0] + f.r[0] * Math.cos(el) * Math.sin(az), f.c[1] + f.r[1] * Math.sin(el), f.c[2] + f.r[2] * Math.cos(el) * Math.cos(az)); v.applyMatrix4(group.matrixWorld).project(cam); const rpx = (e.rad * f.r[0] * 1.0) / (2 * d * Math.tan((cam.fov * Math.PI) / 360)) * H; return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H, rpx]; });
    return renderer.info.render;
  },
  hairObj: () => hairObj,
  info: () => ({ draws: renderer.info.render.calls, tris: renderer.info.render.triangles, tex: renderer.info.memory.textures }),
};
