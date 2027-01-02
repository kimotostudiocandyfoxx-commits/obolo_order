// ANIMAL V3 test bench: the CURRENT mesh + v3 parts (code glasses, shrink-wrapped face decals). ?animal=wolf&view=front|side|back|q34&v3=1&bench=1&look=bold&w=1024&h=1536  (orthographic, art scale 1394 px/unit like a3d-refs)
import * as THREE from 'three';
import { loadAnimal3d } from '@/lib/animal3d/loadAnimal';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { attachFaceV3 } from '@/lib/animal3d/v3/faceV3';
import { FACE_TABLE } from '@/lib/animal3d/v3/animalFace';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 1024), H = +(q.get('h') ?? 1536); const animal = (q.get('animal') ?? 'wolf') as never; const view = q.get('view') ?? 'front'; const look = (q.get('look') ?? 'bold') as never;
document.body.style.margin = '0'; const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H); document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#ffffff'); scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a9c8, 1.9)); const dl = new THREE.DirectionalLight(0xffffff, 1.0); dl.position.set(1, 3, 4); scene.add(dl);
(window as any).__ready = false;
(async () => {
  // body=raw: the Tripo v3 body alone (static mesh, no rig): rotated to face +z, scaled to 1.0 tall, feet on y = 0, like the art views
  let a: any; if (q.get('body') === 'raw') { const g = await new GLTFLoader().loadAsync(q.get('glb') ?? '/wolfN.raw.glb'); const root = g.scene; root.rotation.y = -Math.PI / 2; const holder = new THREE.Group(); holder.add(root); scene.add(holder); holder.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root); const s = 1 / (bb.max.y - bb.min.y); root.scale.setScalar(s); root.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(root); root.position.set(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2); holder.updateMatrixWorld(true); let mesh: THREE.Mesh | null = null; root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; if (m.isMesh) { const mt = m.material as THREE.MeshStandardMaterial; if (q.get('lit') !== '1' && mt.map) { const mb = new THREE.MeshBasicMaterial({ map: mt.map }); mb.map!.colorSpace = THREE.SRGBColorSpace; m.material = mb; } } }); a = { root: holder, mesh, attach: (o: THREE.Object3D) => holder.add(o), update: () => undefined }; }
  else { a = await loadAnimal3d(animal); await a.setStyle((q.get('color') ?? 'sakura') as never, (q.get('baked') ?? 'normal') as never); scene.add(a.root); a.update?.(0.016); }
  let info: Record<string, number> = {}; let f: ReturnType<typeof attachFaceV3> | null = null;
  if (q.get('v3') !== '0') { f = attachFaceV3(a, animal, { bench: q.get('body') === 'raw' ? false : q.get('bench') !== '0', size: (q.get('size') as never) ?? 'art', look, glasses: q.get('glasses') !== '0', marks: q.get('marks') !== '0' }); info = f.info; await f.ready; a.update?.(0.016); }
  scene.updateMatrixWorld(true); const S = FACE_TABLE[animal as keyof typeof FACE_TABLE].art; const ppu = S.pxPerUnit; const cy = (S.feetY - H / 2) / ppu; // model y at the image centre (art feet row -> y 0)
  let cam: THREE.Camera;
  if (view.startsWith('q34')) { const pc = new THREE.PerspectiveCamera(q.get('zoom') === 'head' ? 14 : 30, W / H, 0.05, 50); const d = q.get('zoom') === 'head' ? 4.2 : 3.4; const yaw = (view === 'q34l' ? -35 : 35) * Math.PI / 180; const cyy = q.get('zoom') === 'head' ? info.eyeY - 0.02 : 0.5; pc.position.set(Math.sin(yaw) * d, cyy + 0.08, Math.cos(yaw) * d); pc.lookAt(0, cyy, 0); cam = pc; }
  else { const oc = new THREE.OrthographicCamera(-W / 2 / ppu, W / 2 / ppu, H / 2 / ppu, -H / 2 / ppu, 0.01, 50); const sx = +(q.get('cx') ?? S.cx), lensPx = +(q.get('lens') ?? 265); const yaw = view === 'side' ? Math.PI / 2 : view === 'back' ? Math.PI : 0;
    // art pixel -> model: y = (feetY - py) / ppu; front x = (px - cx) / ppu; back x = -(px - cx) / ppu; side: the lens centre sits at px `lens` (z = glasses z), screen right = -z
    const fc = info.cx ?? 0; const ctr = view === 'side' ? new THREE.Vector3(0, cy, (info.glassesZ ?? 0.3) - (W / 2 - lensPx) / ppu) : new THREE.Vector3(view === 'back' ? fc + (sx - W / 2) / ppu : fc + (W / 2 - sx) / ppu, cy, 0);
    oc.position.set(ctr.x + Math.sin(yaw) * 10, ctr.y, ctr.z + Math.cos(yaw) * 10); oc.lookAt(ctr); cam = oc; }
  r.render(scene, cam); (window as any).__info = info; (window as any).__ready = true; void f;
})().catch((e) => { console.error('ERR', e?.message ?? e); (window as any).__ready = 'err'; });
