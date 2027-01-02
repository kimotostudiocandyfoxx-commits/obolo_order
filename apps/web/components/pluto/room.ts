import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLUTO_GENRES, SHELF } from '@/lib/pluto/config';
import type { PlutoBook } from '@/lib/pluto/types';

/**
 * The inside of My Library as a real 3D room (¥0, procedural; the look follows the concept sheets plutoI1-I6 / X3): a round stem room whose wall is a curved shelf of 11 rows, the past works standing on it as thick volumes in their genre colour among
 * thin filler spines (8 works per row, work n at column n % 8, row n / 8, newest lowest), a timber spiral stair climbing along the wall, a rose rug with a reading chair and a table with an open book, a round snowy window, flat warm lamps, and the mushroom's
 * domed ceiling with gill ribs. Draws: wall 1, shelf boards 1, books 1 (instanced), stair 1, dome 1, ribs 1, floor + rug 2, furniture 1, window 2, lamps 1 (about 12). Pure three.js, no textures, no glow, no black.
 */
export const ROOM = { R: 8, rowH: 2.1, slots: 96, rows: SHELF.rows, cols: SHELF.cols };
const col = (hex: string) => new THREE.Color(hex);
function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color, ry = 0): THREE.BufferGeometry => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.rotateY(ry); g.translate(x, y, z); return paint(g, c); };
const lam = () => new THREE.MeshLambertMaterial({ vertexColors: true });
const FILL = ['#e9d3e6', '#d5daf2', '#f6dcc4', '#d6ead9', '#f3e6bd', '#e3cdd8'].map(col);
const rnd = (i: number) => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };

export type Room = { scene: THREE.Scene; camera: THREE.PerspectiveCamera; place(c: number, r: number): void; pick(nx: number, ny: number): number | null; draws(): number; tris(): number; focusBook(): number; dispose(): void };
export function createRoom(books: readonly PlutoBook[]): Room {
  const scene = new THREE.Scene(); scene.background = col('#f1dfcb');
  scene.add(new THREE.HemisphereLight('#fff8ee', '#f0d8c2', 2.1)); scene.add(new THREE.AmbientLight('#fff4e6', 1.3));
  const { R, rowH, slots, rows } = ROOM; const H = rows * rowH + 2.4; const mats: THREE.Material[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Material, name: string, shadow = false) => { const o = new THREE.Mesh(g, m); o.name = name; o.frustumCulled = false; scene.add(o); mats.push(m); void shadow; return o; };
  // wall (cream plaster), floor, dome with gill ribs
  const wall = new THREE.CylinderGeometry(R + 0.35, R + 0.35, H, 48, 1, true); wall.translate(0, H / 2 - 0.4, 0); add(paint(wall, col('#fdf1e0')), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide }), 'wall');
  const floor = new THREE.CircleGeometry(R + 0.35, 40); floor.rotateX(-Math.PI / 2); floor.translate(0, -0.4, 0); add(paint(floor, col('#eed2aa')), lam(), 'floor');
  const rug = new THREE.CircleGeometry(3.4, 32); rug.rotateX(-Math.PI / 2); rug.scale(1, 1, 0.78); rug.translate(0, -0.37, 0.4); add(paint(rug, col('#ef9fb8')), lam(), 'rug');
  const dome = new THREE.SphereGeometry(R + 0.35, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 0.55, 1); dome.translate(0, H - 0.4, 0); add(paint(dome, col('#f7d3df')), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide }), 'dome');
  const ribs: THREE.BufferGeometry[] = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; const g = new THREE.BoxGeometry(0.12, 0.08, (R + 0.3) * 0.85).toNonIndexed(); g.translate(0, 0, (R + 0.3) * 0.42); g.rotateX(-0.42); g.rotateY(a); g.translate(0, H - 0.5, 0); ribs.push(paint(g, col('#fbe9d4'))); }
  add(mergeGeometries(ribs, false)!, lam(), 'ribs');
  // shelf boards (one instanced ring segment per slot pair) and the books
  const boardG = new THREE.BoxGeometry((2 * Math.PI * R) / 24 + 0.06, 0.14, 0.8); const boards = new THREE.InstancedMesh(boardG, new THREE.MeshLambertMaterial({ color: '#d4a87c' }), rows * 24); boards.name = 'boards'; boards.frustumCulled = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  let bi = 0; for (let r = 0; r < rows; r++) for (let s = 0; s < 24; s++) { const a = ((s + 0.5) / 24) * Math.PI * 2; e.set(0, a, 0); q.setFromEuler(e); m4.compose(p.set(Math.sin(a) * (R - 0.3), r * rowH - 0.3, Math.cos(a) * (R - 0.3)), q, sc); boards.setMatrixAt(bi++, m4); } boards.instanceMatrix.needsUpdate = true; scene.add(boards); mats.push(boards.material as THREE.Material);
  const bookG = new THREE.BoxGeometry(1, 1, 1); const vols = new THREE.InstancedMesh(bookG, new THREE.MeshLambertMaterial(), rows * slots); vols.name = 'books'; vols.frustumCulled = false; const idx = new Int16Array(rows * slots).fill(-1); const c = new THREE.Color();
  let vi = 0;
  for (let r = 0; r < rows; r++) for (let s = 0; s < slots; s++) {
    const within = s % 12; if (within === 6) continue; const bay = Math.floor(s / 12); const isWork = within === 5; const work = isWork ? r * ROOM.cols + bay : -1; const real = work >= 0 && work < books.length ? books[work] : null;
    const a = ((isWork ? s + 1 : s + 0.5) / slots) * Math.PI * 2;
    const w = real ? 1.3 : isWork ? 0.4 : 0.36 + rnd(vi) * 0.16, h = real ? 1.62 : 1.15 + rnd(vi + 7) * 0.45, d = real ? 0.62 : 0.55;
    if (real) c.set(PLUTO_GENRES.find((g) => g.id === real.genre)?.hex ?? '#cccccc'); else c.copy(FILL[vi % FILL.length]).lerp(col('#fff7ea'), 0.2 * rnd(vi + 3));
    e.set(0, a + Math.PI, 0); q.setFromEuler(e); m4.compose(p.set(Math.sin(a) * (R - 0.62), r * rowH - 0.3 + 0.07 + h / 2, Math.cos(a) * (R - 0.62)), q, sc.set(w, h, d)); vols.setMatrixAt(vi, m4); vols.setColorAt(vi, c); if (real) idx[vi] = work; vi++;
  }
  vols.count = vi; vols.instanceMatrix.needsUpdate = true; if (vols.instanceColor) vols.instanceColor.needsUpdate = true; scene.add(vols); mats.push(vols.material as THREE.Material);
  // the spiral stair: 0.26 per step, 0.15 rad per step, along the wall inside the shelves
  const stepG = new THREE.BoxGeometry(1.5, 0.12, 0.9); const nSteps = Math.floor((rows * rowH) / 0.26); const stair = new THREE.InstancedMesh(stepG, new THREE.MeshLambertMaterial({ color: '#e2b587' }), nSteps); stair.name = 'stair'; stair.frustumCulled = false;
  for (let i = 0; i < nSteps; i++) { const a = i * 0.15 + 0.4; e.set(0, a + Math.PI / 2, 0); q.setFromEuler(e); m4.compose(p.set(Math.sin(a) * (R - 1.55), i * 0.26 - 0.1, Math.cos(a) * (R - 1.55)), q, sc.set(1, 1, 1)); stair.setMatrixAt(i, m4); } stair.instanceMatrix.needsUpdate = true; scene.add(stair); mats.push(stair.material as THREE.Material);
  // furniture: reading chair, a small table with an open book, warm flat lamps, a round snowy window
  const fur: THREE.BufferGeometry[] = [box(1.3, 0.5, 1.2, -0.2, 0.0, 0.2, col('#b9a6dd')), box(1.3, 1.1, 0.3, -0.2, 0.55, -0.35, col('#a896d0')), box(0.3, 0.7, 1.2, -0.85, 0.2, 0.2, col('#a896d0')), box(0.3, 0.7, 1.2, 0.45, 0.2, 0.2, col('#a896d0')), box(0.9, 0.09, 0.9, 1.9, 0.62, 0.3, col('#c79868')), box(0.12, 0.62, 0.12, 1.9, 0.27, 0.3, col('#b98a62')), box(0.5, 0.06, 0.4, 1.9, 0.7, 0.3, col('#fbf4e6'))];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; fur.push(box(0.22, 0.32, 0.16, Math.sin(a) * (R - 0.15), 3.3 + (i % 2) * 6.4, Math.cos(a) * (R - 0.15), col('#f3cf82'), a)); }
  add(mergeGeometries(fur, false)!, lam(), 'furniture');
  const win = new THREE.CircleGeometry(1.15, 32); win.translate(0, 0, 0); const winM = new THREE.Mesh(paint(win, col('#dfe4fa')), new THREE.MeshBasicMaterial({ vertexColors: true })); winM.position.set(0, 3.4, -(R + 0.3)); winM.name = 'window'; scene.add(winM); mats.push(winM.material as THREE.Material);
  const rim = new THREE.TorusGeometry(1.2, 0.1, 8, 32); const rimM = new THREE.Mesh(rim, new THREE.MeshLambertMaterial({ color: '#d4a87c' })); rimM.position.copy(winM.position); scene.add(rimM); mats.push(rimM.material as THREE.Material);
  const camera = new THREE.PerspectiveCamera(72, 0.46, 0.1, 80); const ray = new THREE.Raycaster(); let focus = -1;
  const api: Room = {
    scene, camera,
    /** col (float, 8 per turn, 0 = the door side) and row (float): stand in the middle, face the wall, climb with the rows */
    place(cf, rf) { const yaw = ((cf * 12 + 6) / slots) * Math.PI * 2; const y = 0.9 + rf * rowH; camera.position.set(0, y, 0); camera.lookAt(Math.sin(yaw) * R, y + 0.15, Math.cos(yaw) * R); camera.updateMatrixWorld(true); focus = Math.round(rf) * ROOM.cols + ((Math.round(cf) % ROOM.cols) + ROOM.cols) % ROOM.cols; },
    pick(nx, ny) { ray.setFromCamera(new THREE.Vector2(nx, ny), camera); const h = ray.intersectObject(vols, false)[0]; if (!h || h.instanceId === undefined) return null; const w = idx[h.instanceId]; return w >= 0 ? w : null; },
    draws: () => scene.children.filter((o) => (o as THREE.Mesh).isMesh).length,
    tris: () => { let n = 0; scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const g = m.geometry; const t = (g.index ? g.index.count : g.attributes.position.count) / 3; n += m instanceof THREE.InstancedMesh ? t * m.count : t; }); return Math.round(n); },
    focusBook: () => focus,
    dispose() { scene.traverse((o) => { (o as THREE.Mesh).geometry?.dispose?.(); }); mats.forEach((m) => m.dispose()); },
  };
  return api;
}
