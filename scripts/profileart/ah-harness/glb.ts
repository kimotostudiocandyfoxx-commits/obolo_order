// plain GLB viewer for the Tripo comparison (P2): ?glb=<url>&w=&h=   window.__glb.show(yaw, {y, dist, fov}) 
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 520);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(+(q.get('dsf') ?? 1)); renderer.setSize(W, H); document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#f3ecd9'); scene.add(new THREE.HemisphereLight(0xffffff, 0xcccccc, 2.2)); const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(-1, 2, 3); scene.add(dl);
const gltf = await new GLTFLoader().loadAsync(q.get('glb')!); const g = new THREE.Group(); g.add(gltf.scene); scene.add(g);
const bb = new THREE.Box3().setFromObject(gltf.scene); const sz = bb.getSize(new THREE.Vector3()); const ctr = bb.getCenter(new THREE.Vector3());
gltf.scene.position.sub(new THREE.Vector3(ctr.x, bb.min.y, ctr.z)); const sc = 1 / sz.y; g.scale.setScalar(sc); // 1.0 tall, feet on y = 0
let tris = 0; gltf.scene.traverse((o: any) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
const cam = new THREE.PerspectiveCamera(22, W / H, 0.05, 50);
(window as any).__glb = { ready: true, tris, size: sz.toArray(), show(yaw: number, o: { y?: number; dist?: number; fov?: number } = {}) { g.rotation.y = (yaw * Math.PI) / 180; cam.fov = o.fov ?? 22; cam.aspect = W / H; cam.updateProjectionMatrix(); const y = o.y ?? 0.5; cam.position.set(0, y, o.dist ?? 3.4); cam.lookAt(0, y, 0); renderer.render(scene, cam); } };
