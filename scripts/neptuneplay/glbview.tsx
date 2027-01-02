// QA (not shipped): every Neptune GLB from 4 directions at yaw 0, to measure which way each model faces (door / face toward +z after the yaw).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const kinds = ['bubble', 'whale', ...'abcdefgh'.split('').map((k) => 'oshi-' + k)];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(1600, 2000); renderer.setClearColor('#c9e6ee'); document.body.appendChild(renderer.domElement);
renderer.autoClear = false; let done = 0;
const CW = 400, CH = 200;
kinds.forEach((k, row) => new GLTFLoader().load(`/neptune/${k}.glb`, (g) => {
  let mesh: THREE.Mesh | null = null; g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; });
  const m = mesh as THREE.Mesh; const map = (m.material as THREE.MeshStandardMaterial).map; const mat = new THREE.MeshBasicMaterial({ map });
  for (let c = 0; c < 4; c++) {
    const scene = new THREE.Scene(); const me = new THREE.Mesh(m.geometry, mat); me.rotation.y = (c * Math.PI) / 2; scene.add(me);
    const cam = new THREE.OrthographicCamera(-0.75, 0.75, 0.75, -0.75, 0.1, 10); cam.position.set(0, 0.3, 3); cam.lookAt(0, 0, 0);
    renderer.setViewport(c * CW, 2000 - (row + 1) * CH, CW, CH); renderer.setScissor(c * CW, 2000 - (row + 1) * CH, CW, CH); renderer.setScissorTest(true); cam.left = -0.75 * (CW / CH); cam.right = 0.75 * (CW / CH); cam.updateProjectionMatrix(); renderer.render(scene, cam);
  }
  if (++done === kinds.length) (window as unknown as { __done: boolean }).__done = true;
}, undefined, () => { if (++done === kinds.length) (window as unknown as { __done: boolean }).__done = true; }));
