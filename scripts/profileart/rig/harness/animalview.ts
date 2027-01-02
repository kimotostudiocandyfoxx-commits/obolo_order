import * as THREE from 'three';
import { loadAnimal3d } from '@/lib/animal3d/loadAnimal';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844), DSF = +(q.get('dsf') ?? 3);
const animal = (q.get('animal') ?? 'rabbit') as never, colour = (q.get('color') ?? 'sakura') as never, look = (q.get('look') ?? 'normal') as never; const yaw = +(q.get('yaw') ?? 0) * Math.PI / 180; const zoom = q.get('zoom') === 'head';
document.body.style.margin = '0'; const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(DSF); r.setSize(W, H); document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#dfe3f2'); scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a9c8, 1.7)); const dl = new THREE.DirectionalLight(0xffffff, 1.3); dl.position.set(2, 4, 3); scene.add(dl);
const cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 50); (window as any).__ready = false;
(async () => { const a = await loadAnimal3d(animal); await a.setStyle(colour, look); scene.add(a.root); a.root.rotation.y = 0; a.update?.(0.016);
  const c = zoom ? new THREE.Vector3(0, 0.82, 0) : new THREE.Vector3(0, 0.5, 0); const d = zoom ? 1.35 : 3.0; cam.position.set(Math.sin(yaw) * d, c.y + 0.05, Math.cos(yaw) * d); cam.lookAt(c); r.render(scene, cam); (window as any).__ready = true; })().catch((e) => { console.error('ERR', e?.message ?? e); (window as any).__ready = 'err'; });
