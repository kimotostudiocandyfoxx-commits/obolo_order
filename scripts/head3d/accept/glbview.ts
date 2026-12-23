// plain GLB viewer for stills: ?u=<glb url>&yaw=<deg>&w=<px> ; window.ready, window.shot()
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const q = new URLSearchParams(location.search);
const W = Number(q.get('w') || 512), H = Math.round(W * 1.5);
const c = document.createElement('canvas'); c.width = W; c.height = H; document.body.appendChild(c);
const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H, false); r.setClearColor(0xffffff, 0);
const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0xdddddd, 2.4)); const sun = new THREE.DirectionalLight(0xffffff, 1.0); sun.position.set(-0.3, 0.8, 1); scene.add(sun);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
(window as any).ready = new Promise((ok) => {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  l.load(q.get('u')!, (g) => {
    g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const mt = m.material as THREE.MeshStandardMaterial; m.material = new THREE.MeshBasicMaterial({ map: mt.map, side: THREE.DoubleSide }); } });
    const root = new THREE.Group(); root.add(g.scene); root.rotation.y = THREE.MathUtils.degToRad(Number(q.get('yaw') || 0)); scene.add(root); root.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(root), h = bb.max.y - bb.min.y, cx = (bb.min.x + bb.max.x) / 2;
    const f = (h / 0.92), a = W / H; cam.left = cx - f * a / 2; cam.right = cx + f * a / 2; cam.bottom = bb.min.y - f * 0.04; cam.top = cam.bottom + f; cam.updateProjectionMatrix(); cam.position.set(cx, 0, 10); cam.lookAt(cx, 0, 0);
    ok(true);
  });
});
(window as any).shot = () => { r.render(scene, cam); return c.toDataURL('image/png'); };
