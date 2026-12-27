// harness page of an ANIMAL 3D figure (lib/animal3d) for the side-by-side with the human: window.__a3d.show(animal, colour, look, yaw, { y, dist, fov })
import * as THREE from 'three';
import { loadAnimal3d } from '../../../apps/web/lib/animal3d/loadAnimal';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(+(q.get('dsf') ?? 1)); renderer.setSize(W, H); document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#f3ecd9'); const cam = new THREE.PerspectiveCamera(+(q.get('fov') ?? 22), W / H, 0.05, 50);
const cache = new Map<string, Awaited<ReturnType<typeof loadAnimal3d>>>(); let cur: Awaited<ReturnType<typeof loadAnimal3d>> | null = null;
(window as unknown as { __a3d: unknown }).__a3d = { ready: true,
  async show(animal: string, colour: string, look: string | null, yawDeg: number, o: { y?: number; dist?: number; fov?: number } = {}) {
    let a = cache.get(animal); if (!a) { a = await loadAnimal3d(animal as never, 'animal3d'); cache.set(animal, a); } if (cur) scene.remove(cur.root); cur = a; scene.add(a.root);
    await a.setStyle(colour as never, look as never); a.root.rotation.y = (yawDeg * Math.PI) / 180; cam.fov = o.fov ?? 22; cam.aspect = W / H; cam.updateProjectionMatrix();
    const t = Math.tan((cam.fov * Math.PI) / 360), d = o.dist ?? Math.max(0.55 / t, 0.28 / (t * (W / H))); cam.position.set(0, o.y ?? 0.52, d); cam.lookAt(0, o.y ?? 0.52, 0); renderer.render(scene, cam);
  } };
