// QA harness (not shipped): one Venus GLB alone, ?m=cone&yaw=..  (window.__glb.cam(yaw, pitch, dist)) to measure the front.
import * as THREE from 'three';
import { loadVenusGlb, glbMaterial, type GlbKind } from '@/components/venus/glb';
const q = new URLSearchParams(window.location.search); const kind = (q.get('m') ?? 'cone') as GlbKind;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(2); r.setSize(390, 844); document.body.style.margin = '0'; document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#fbe3d3'); const cam = new THREE.PerspectiveCamera(34, 390 / 844, 0.1, 200); const g = new THREE.Group(); scene.add(g);
const grid = new THREE.GridHelper(20, 20, 0xbb8877, 0xddbbaa); scene.add(grid);
let yaw = 0, pitch = 0.15, dist = 26; const place = () => { cam.position.set(Math.sin(yaw) * dist, 4 + Math.sin(pitch) * dist, Math.cos(yaw) * dist); cam.lookAt(0, 4, 0); r.render(scene, cam); };
loadVenusGlb(kind).then((m) => { const mesh = new THREE.Mesh(m.geometry, glbMaterial(m.map)); g.add(mesh); (window as unknown as { __glb: unknown }).__glb = { ready: true, size: m.size.toArray(), tris: m.tris, cam: (y: number, p: number, d: number) => { yaw = y; pitch = p; dist = d; place(); } }; place(); });
