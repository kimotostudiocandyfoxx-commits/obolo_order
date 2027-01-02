// QA (not shipped): every My Balloon GLB from 4 directions with its front turned to +z (yaw -90).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const kinds = (new URLSearchParams(location.search).get('k') ?? 'my,oshi-a,oshi-b,oshi-c,stair').split(','); const C = 400, H = kinds.length * C;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1600, H); r.setClearColor('#dfe6f7'); document.body.style.margin = '0'; document.body.appendChild(r.domElement); r.autoClear = false; r.setScissorTest(true); let n = 0;
kinds.forEach((k, row) => new GLTFLoader().load(`/uranus-balloon/${k}.glb`, (g) => {
  g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = new THREE.MeshBasicMaterial({ map: (m.material as THREE.MeshStandardMaterial).map }); });
  const b = new THREE.Box3().setFromObject(g.scene), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); g.scene.position.sub(c); const p = new THREE.Group(); p.add(g.scene); const S = new THREE.Scene(); S.add(p); const m = Math.max(s.x, s.y, s.z) * 0.6; console.warn(k, s.x.toFixed(2), s.y.toFixed(2), s.z.toFixed(2));
  const cam = new THREE.OrthographicCamera(-m, m, m, -m, 0.1, 50); cam.position.set(0, m * 1.2, 10 * 0.6); cam.lookAt(0, 0, 0);
  [0, -0.7, -Math.PI / 2, Math.PI].forEach((a, i) => { p.rotation.y = a - Math.PI / 2; r.setViewport(i * C, H - (row + 1) * C, C, C); r.setScissor(i * C, H - (row + 1) * C, C, C); r.clear(); r.render(S, cam); }); if (++n === kinds.length) (window as unknown as { __uranus: unknown }).__uranus = {};
}));
