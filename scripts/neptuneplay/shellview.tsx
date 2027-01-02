// QA (not shipped): the Tripo shell model from 4 yaws + top + bottom, and a y / z histogram of its triangles (to find the hinge plane).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(1800, 900); renderer.setClearColor('#c9e6ee'); document.body.appendChild(renderer.domElement); renderer.autoClear = false;
new GLTFLoader().load('/neptune/shell.glb', (g) => {
  let mesh: THREE.Mesh | null = null; g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; });
  const m = mesh as THREE.Mesh; const map = (m.material as THREE.MeshStandardMaterial).map; const mat = new THREE.MeshBasicMaterial({ map }); mat.side = THREE.DoubleSide;
  const views: [number, number, number][] = [[0, 0.3, 3], [3, 0.3, 0], [0, 0.3, -3], [-3, 0.3, 0], [0, 3, 0.01], [0, -3, 0.01]];
  views.forEach((v, i) => { const scene = new THREE.Scene(); scene.add(new THREE.Mesh(m.geometry, mat)); const cam = new THREE.OrthographicCamera(-0.7, 0.7, 0.7, -0.7, 0.1, 10); cam.position.set(...v); cam.up.set(0, v[1] > 2 || v[1] < -2 ? 0 : 1, v[1] > 2 ? -1 : v[1] < -2 ? 1 : 0); cam.lookAt(0, 0, 0); renderer.setViewport(i * 300, 0, 300, 300); renderer.setScissor(i * 300, 0, 300, 300); renderer.setScissorTest(true); renderer.render(scene, cam); });
  { const scene = new THREE.Scene(); scene.add(new THREE.Mesh(m.geometry, mat)); const cam = new THREE.OrthographicCamera(-0.55, 0.55, 0.55, -0.55, 0.1, 10); cam.position.set(0, 3, 0.01); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); renderer.setViewport(0, 300, 600, 600); renderer.setScissor(0, 300, 600, 600); renderer.render(scene, cam); }
  { const scene = new THREE.Scene(); scene.add(new THREE.Mesh(m.geometry, mat)); const cam = new THREE.OrthographicCamera(-0.55, 0.55, 0.55, -0.55, 0.1, 10); cam.position.set(0, 0, 3); cam.lookAt(0, 0, 0); renderer.setViewport(600, 300, 600, 600); renderer.setScissor(600, 300, 600, 600); renderer.render(scene, cam); }
  { const scene = new THREE.Scene(); scene.add(new THREE.Mesh(m.geometry, mat)); const cam = new THREE.OrthographicCamera(-0.55, 0.55, 0.55, -0.55, 0.1, 10); cam.position.set(3, 0, 0); cam.lookAt(0, 0, 0); renderer.setViewport(1200, 300, 600, 600); renderer.setScissor(1200, 300, 600, 600); renderer.render(scene, cam); }
  // histogram of triangle centroids: rows = y in 10 bins, printed into the page title
  const p = m.geometry.attributes.position, idx = m.geometry.index; const n = idx ? idx.count / 3 : p.count / 3; const h: number[][] = Array.from({ length: 10 }, () => Array(10).fill(0));
  for (let t = 0; t < n; t++) { let cy = 0, cz = 0; for (let k = 0; k < 3; k++) { const vi = idx ? idx.getX(t * 3 + k) : t * 3 + k; cy += p.getY(vi); cz += p.getZ(vi); } cy /= 3; cz /= 3; const by = Math.max(0, Math.min(9, Math.floor((cy + 0.5) * 10))), bz = Math.max(0, Math.min(9, Math.floor((cz + 0.5) * 10))); h[by][bz]++; }
  document.title = JSON.stringify(h); (window as unknown as { __done: boolean }).__done = true;
});
