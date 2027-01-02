// QA (not shipped): the closed game shell from eight sides (front, 3/4 views, sides, back, top, low) in two tints, unlit like the world.
import * as THREE from 'three';
import { loadClosedShell } from '@/components/neptune/closedShell';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(1600, 800); renderer.setClearColor('#a9dde6'); document.body.appendChild(renderer.domElement); renderer.autoClear = false;
const DEGS = [99999, 2200, 1800];
void Promise.all(DEGS.map((d) => loadClosedShell(d, 95))).then((all) => {
  const cs0 = all[0]; if (!cs0) { document.title = 'nofile'; (window as unknown as { __done: boolean }).__done = true; return; }
  const views: [number, number][] = [[0, 0.25], [0.8, 0.25], [1.57, 0.25], [2.4, 0.25], [3.14, 0.25], [-0.8, 0.25], [0, 1.2], [0, -0.6]];
  all.forEach((cs, r) => views.forEach(([yaw, el], c) => {
    if (!cs) return; const scene = new THREE.Scene(); const m = new THREE.Mesh(cs.geometry, new THREE.MeshBasicMaterial({ map: cs.map, side: THREE.DoubleSide })); scene.add(m);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); const d = 2.6; cam.position.set(Math.sin(yaw) * Math.cos(el) * d, Math.sin(el) * d + 0.15, Math.cos(yaw) * Math.cos(el) * d); cam.lookAt(0, 0.15, 0);
    renderer.setViewport(c * 200, (2 - r) * 266, 200, 266); renderer.setScissor(c * 200, (2 - r) * 266, 200, 266); renderer.setScissorTest(true); renderer.render(scene, cam);
  }));
  document.title = JSON.stringify(all.map((a) => a?.tris)); (window as unknown as { __done: boolean }).__done = true;
});
