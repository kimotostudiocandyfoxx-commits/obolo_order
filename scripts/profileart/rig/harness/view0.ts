// quick mesh viewer (unrecoloured albedo, plain) for landmark picking. Query: base, animal, w, h
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setSize(W, H); document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#f3ecd9'); const cam = new THREE.PerspectiveCamera(22, W / H, 0.05, 50);
const base = q.get('base')!; let cur: THREE.Group | null = null; let helpers: THREE.Object3D[] = [];
(window as any).__v = {
  async load(animal: string) { if (cur) scene.remove(cur); const g = await new GLTFLoader().loadAsync(`${base}/${animal}.glb`); g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; m.map!.colorSpace = THREE.NoColorSpace; (o as THREE.Mesh).material = new THREE.MeshBasicMaterial({ map: m.map! }); } }); cur = g.scene; scene.add(cur); return true; },
  /** lines: [[x0,y0,z0,x1,y1,z1],...] debug segments; pts: [[x,y,z]] */
  debug(lines: number[][], pts: number[][]) { helpers.forEach((h) => scene.remove(h)); helpers = []; const ls = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines.flatMap((l) => [new THREE.Vector3(l[0], l[1], l[2]), new THREE.Vector3(l[3], l[4], l[5])])), new THREE.LineBasicMaterial({ color: 0xff0000, depthTest: false })); ls.renderOrder = 9; scene.add(ls); helpers.push(ls); for (const p of pts) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.012), new THREE.MeshBasicMaterial({ color: 0x0000ff, depthTest: false })); s.position.set(p[0], p[1], p[2]); s.renderOrder = 10; scene.add(s); helpers.push(s); } },
  show(yaw: number, o: { y?: number; dist?: number; fov?: number; pitch?: number } = {}) { if (cur) cur.rotation.y = (yaw * Math.PI) / 180; cam.fov = o.fov ?? 22; cam.aspect = W / H; cam.updateProjectionMatrix(); const d = o.dist ?? 4.2; const p = ((o.pitch ?? 0) * Math.PI) / 180; const y = o.y ?? 0.5; cam.position.set(0, y + Math.sin(p) * d, Math.cos(p) * d); cam.lookAt(0, y, 0); renderer.render(scene, cam); },
  ready: true,
};
