// RAW body viewer: ?glb=/wolfN.raw.glb&view=front|side|back|q34l|q34r  (orthographic for front/side/back at art scale 1394 px/unit, ear tip -> boot sole normalised to 1.0 unit, feet on y=0, image 1024x1536, art rows 77..1471); lit flat so the albedo shows.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 1024), H = +(q.get('h') ?? 1536); const view = q.get('view') ?? 'front';
document.body.style.margin = '0'; const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H); document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#ffffff'); scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d0e0, 2.1)); const dl = new THREE.DirectionalLight(0xffffff, 0.6); dl.position.set(1, 2, 3); scene.add(dl);
(window as any).__ready = false;
new GLTFLoader().load(q.get('glb') ?? '/wolfN.raw.glb', (g) => {
  const root = g.scene; root.rotation.y = +(q.get('rot') ?? -90) * Math.PI / 180; scene.add(root); root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root); const sz = bb.getSize(new THREE.Vector3()); const s = 1 / sz.y; root.scale.setScalar(s); root.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(root); const c = b2.getCenter(new THREE.Vector3()); root.position.set(-c.x, -b2.min.y, -c.z); root.updateMatrixWorld(true);
  const info = { size: sz.toArray(), tris: 0 }; root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { info.tris += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3; const mat = m.material as THREE.MeshStandardMaterial; if (q.get('lit') !== '1' && mat.map) { const mb = new THREE.MeshBasicMaterial({ map: mat.map }); mb.map!.colorSpace = THREE.SRGBColorSpace; m.material = mb; } else if (mat.metalness !== undefined) { mat.metalness = 0; mat.roughness = 1; } } });
  const ppu = 1394; const yawD: Record<string, number> = { front: 0, side: 90, back: 180, q34l: -35, q34r: 35 }; const yaw = (q.get('yaw') !== null ? +(q.get('yaw') as string) : (yawD[view] ?? 0)) * Math.PI / 180; const cy = (1471 - H / 2) / ppu;
  let cam: THREE.Camera; if (view.startsWith('q34')) { const pc = new THREE.PerspectiveCamera(22, W / H, 0.05, 50); pc.position.set(Math.sin(yaw) * 4.2, 0.5 + 0.1, Math.cos(yaw) * 4.2); pc.lookAt(0, 0.5, 0); cam = pc; }
  else { const oc = new THREE.OrthographicCamera(-W / 2 / ppu, W / 2 / ppu, H / 2 / ppu, -H / 2 / ppu, 0.01, 50); oc.position.set(Math.sin(yaw) * 10, cy, Math.cos(yaw) * 10); oc.lookAt(0, cy, 0); cam = oc; }
  r.render(scene, cam); (window as any).__info = info; (window as any).__ready = true;
}, undefined, (e) => { console.error('ERR', String(e)); (window as any).__ready = 'err'; });
