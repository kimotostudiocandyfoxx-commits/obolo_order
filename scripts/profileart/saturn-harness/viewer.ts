// Offline GLB viewer for the Saturn props (not shipped): ?glb=<url>&views=front,side,back,top,q34,q34b&cell=300&bg=%23e9e2d0 -> one canvas grid. Front = +z, so "front" looks from +z towards -z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const q = new URLSearchParams(location.search);
const cell = +(q.get('cell') ?? 300), views = (q.get('views') ?? 'front,side,back,top,q34,q34b').split(',');
const cols = Math.min(views.length, +(q.get('cols') ?? 3)), rows = Math.ceil(views.length / cols);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(cell * cols, cell * rows); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setScissorTest(true);
document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#e9e2d0');
scene.add(new THREE.HemisphereLight(0xffffff, 0xb8aa90, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(2, 4, 3); scene.add(sun);
const g = await new GLTFLoader().loadAsync(q.get('glb')!); scene.add(g.scene);
const wire = q.get('wire') === '1'; if (wire) g.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && 'wireframe' in m) { m.wireframe = true; } });
const box = new THREE.Box3().setFromObject(g.scene), ctr = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), R = size.length() * 0.62;
const grid = new THREE.GridHelper(2, 20, 0x888888, 0xbbbbbb); scene.add(grid);
const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
const dirs: Record<string, [number, number, number]> = { front: [0, 0.15, 1], back: [0, 0.15, -1], side: [1, 0.15, 0], sideL: [-1, 0.15, 0], top: [0, 1, 0.001], q34: [0.7, 0.4, 0.7], q34b: [-0.7, 0.4, 0.7], q34r: [0.7, 0.4, -0.7], below: [0, -1, 0.001] };
views.forEach((v, i) => {
  const d = new THREE.Vector3(...(dirs[v] ?? dirs.front)).normalize(); cam.position.copy(ctr).addScaledVector(d, R * 2.7); cam.lookAt(ctr); cam.updateProjectionMatrix();
  const x = (i % cols) * cell, y = (rows - 1 - Math.floor(i / cols)) * cell; renderer.setViewport(x, y, cell, cell); renderer.setScissor(x, y, cell, cell); renderer.render(scene, cam);
});
(window as any).__done = { size: size.toArray(), ctr: ctr.toArray(), min: box.min.toArray() };
