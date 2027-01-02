import * as THREE from 'three';
import { VENUS_GENRES } from '@/lib/venus/config';
import { venusBendY } from './world';

/** ONE draw for every record cookie of the scene (round the halls, carried by riders, in the Showtime sky): painted discs (public/venus/cookies.webp, one per genre) that face the camera. The scene fills it every frame; `boxes` are what a finger can hit. */
export type CookieItem = { id: string; genre: string; x: number; y: number; z: number; size: number; /** not tappable (the Showtime sky) */ dumb?: boolean };
export type CookieBox = { id: string; x: number; y: number; w: number; h: number; z: number };
export type CookieField = { mesh: THREE.InstancedMesh; fill(items: readonly CookieItem[], camera: THREE.Camera): void; boxes(camera: THREE.PerspectiveCamera, view: DOMRect): CookieBox[]; at(id: string): THREE.Vector3 | null; dispose(): void };
export function createCookieField(max = 32): CookieField {
  const geo = new THREE.PlaneGeometry(1, 1), cells = new Float32Array(max * 2), cell = new THREE.InstancedBufferAttribute(cells, 2); geo.setAttribute('aCell', cell);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, fog: false }); mat.userData.bent = true; // placed on the bent ground here, on the CPU
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * vec2(0.25, 0.5) + aCell;\n#endif'); };
  const mesh = new THREE.InstancedMesh(geo, mat, max); mesh.name = 'cookies'; mesh.frustumCulled = false; mesh.count = 0; let dead = false, loaded = false;
  new THREE.TextureLoader().load('/venus/cookies.webp', (t) => { if (dead) { t.dispose(); return; } t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.needsUpdate = true; loaded = true; }, undefined, () => undefined);
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(); let drawn: (CookieItem & { wy: number })[] = [];
  return {
    mesh,
    fill(items, camera) {
      drawn = items.slice(0, max).map((i) => ({ ...i, wy: i.y + venusBendY(i.x, i.z) }));
      drawn.forEach((i, n) => { M.compose(P.set(i.x, i.wy, i.z), camera.quaternion, S.set(i.size, i.size, 1)); mesh.setMatrixAt(n, M); const g = Math.max(0, VENUS_GENRES.findIndex((q) => q.id === i.genre)); cells[n * 2] = (g % 4) / 4; cells[n * 2 + 1] = 1 - (Math.floor(g / 4) + 1) / 2; });
      mesh.count = loaded ? drawn.length : 0; mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; cell.needsUpdate = true;
    },
    boxes(camera, v) {
      const k = v.height / 2 / Math.tan((camera.fov * Math.PI) / 360); return drawn.flatMap((i) => { if (i.dumb) return []; P.set(i.x, i.wy, i.z); const z = P.distanceTo(camera.position); P.project(camera); if (P.z > 1 || Math.abs(P.x) > 1.05 || Math.abs(P.y) > 1.05) return []; const d = (i.size / z) * k; return [{ id: i.id, x: v.left + (P.x * 0.5 + 0.5) * v.width, y: v.top + (-P.y * 0.5 + 0.5) * v.height, w: d, h: d, z }]; });
    },
    at(id) { const i = drawn.find((q) => q.id === id); return i ? new THREE.Vector3(i.x, i.wy, i.z) : null; },
    dispose() { dead = true; geo.dispose(); mat.map?.dispose(); mat.dispose(); mesh.dispose(); },
  };
}
