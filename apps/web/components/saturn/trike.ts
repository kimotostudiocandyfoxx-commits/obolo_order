// The Bati-trike for My Saturn. PLACEHOLDER (procedural: chubby pink jelly body, 3 record-disc wheels that spin, brass flower horn, pearl headlamp) until the asset lane's GLB trike lands (apps/web/lib/saturn/trike.ts +
// lib/rider/trikeMount.ts, public/saturn/trike-body.glb); then ONLY `loadTrikeRider` below changes (the rider mount form 'trike' is theirs). Frame: faces +z, 1.0 unit = body length = ONE rider figure height, feet level y = 0.
// The rider is the user's animal, seated by lib/rider (createRider) on a Mount built here: the seat node sits on the cushion, the body meshes are the height field for the feet.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRider, type Mount, type Rider } from '@/lib/rider/rider';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { TRIKE_LEN } from '@/lib/saturnplay/config';
import { loadTrike } from '@/lib/saturn/trike';
import { createTrikeMount } from '@/lib/rider/trikeMount';

const wheelTex = (): THREE.CanvasTexture => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#2d2438'; g.fillRect(0, 0, 128, 128); for (let r = 12; r < 62; r += 2.6) { g.strokeStyle = r % 5 < 2.6 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.25)'; g.lineWidth = 1; g.beginPath(); g.arc(64, 64, r, 0, 7); g.stroke(); } const gr = g.createConicGradient(0, 64, 64); ['#ffd3e8', '#d3f0ff', '#e9ffd8', '#fff2c4', '#ffd3e8'].forEach((s, i) => gr.addColorStop(i / 4, s)); g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 24, 0, 7); g.fill(); g.fillStyle = '#d9ad4b'; g.beginPath(); g.arc(64, 64, 5, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
export type PlaceholderTrike = { root: THREE.Group; lean: THREE.Group; body: THREE.Mesh; wheels: THREE.Group[]; update(dt: number, speed: number): void; dispose(): void };
const paint = (g: THREE.BufferGeometry, hex: number) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
export function buildPlaceholderTrike(): PlaceholderTrike {
  const root = new THREE.Group(); root.name = 'trike'; const lean = new THREE.Group(); root.add(lean);
  // 2 vertex-coloured meshes (the pink jelly body for the rider's height field; the small brass / face parts) + 3 wheels (2 draws each: tyre, record face) = 8 draws
  const cap = new THREE.CapsuleGeometry(0.3, 0.42, 6, 14).rotateX(Math.PI / 2);
  const bodyGeo = mergeGeometries([paint(at(cap, 0, 0.3, -0.04, 1.3, 1, 0.95), 0xf6b3c9), paint(at(new THREE.SphereGeometry(0.2, 12, 8), 0, 0.57, -0.06, 1.2, 0.5, 1.4), 0xfff1de), paint(at(new THREE.SphereGeometry(0.2, 12, 8), 0, 0.42, 0.34, 1.5, 0.9, 0.9), 0xf6b3c9)])!;
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ vertexColors: true })); body.name = 'trikeBody';
  const bar = new THREE.CylinderGeometry(0.018, 0.018, 0.5, 6).rotateZ(Math.PI / 2); const hornG = new THREE.LatheGeometry([[0.02, 0], [0.04, 0.05], [0.09, 0.12], [0.14, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 12).rotateX(Math.PI / 2 - 0.3);
  const parts = [paint(at(bar, 0, 0.74, 0.3), 0xd9ad4b), paint(at(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), 0, 0.58, 0.32), 0xd9ad4b), paint(at(hornG, 0, 0.8, 0.34), 0xe3b552), paint(at(new THREE.SphereGeometry(0.06, 10, 8), 0, 0.5, 0.56), 0xfff6e6), paint(at(new THREE.SphereGeometry(0.03, 8, 6), -0.1, 0.44, 0.52), 0x4a3040), paint(at(new THREE.SphereGeometry(0.03, 8, 6), 0.1, 0.44, 0.52), 0x4a3040)];
  const deco = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true })); deco.name = 'trikeDeco';
  lean.add(body, deco);
  const wt = wheelTex(); const tyre = new THREE.MeshLambertMaterial({ color: 0x2d2438 }), face = new THREE.MeshLambertMaterial({ map: wt });
  const wheels: THREE.Group[] = []; const mkW = (x: number, y: number, z: number, r: number, w: number) => { const g = new THREE.Group(); const holder = new THREE.Group(); const spin = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 24, 1, true), tyre); spin.rotation.z = Math.PI / 2; holder.add(spin); for (const sx of [-1, 1]) { const d = new THREE.Mesh(new THREE.CircleGeometry(r, 24), face); d.rotation.y = sx * Math.PI / 2; d.position.x = sx * w / 2; holder.add(d); } g.add(holder); g.position.set(x, y, z); g.userData = { spin: holder, radius: r }; lean.add(g); wheels.push(g); };
  mkW(0, 0.15, 0.33, 0.15, 0.08); mkW(0.34, 0.19, -0.2, 0.19, 0.08); mkW(-0.34, 0.19, -0.2, 0.19, 0.08);
  let roll = 0;
  return { root, lean, body, wheels, update(dt, speed) { roll += speed * dt; for (const w of wheels) (w.userData.spin as THREE.Object3D).rotation.x = roll / (w.userData.radius as number); }, dispose() { root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); wt.dispose(); } };
}
/** a rider Mount over the placeholder (the form is borrowed from 'jupiter' for the tune table; the seat / feet overrides below fit the placeholder) */
function placeholderMount(t: PlaceholderTrike): Mount {
  const seatNode = new THREE.Object3D(); seatNode.name = 'riderSeat'; seatNode.position.set(0, 0.6, -0.06); t.lean.add(seatNode);
  const bati = { root: t.root, real: true, error: null, tick: (dt: number) => t.update(dt, 0), dispose: () => t.dispose() };
  t.root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(t.body);
  return { bati, form: 'jupiter', root: t.root, seatNode, box, width: 0.79, length: 1.0, bodyMeshes: [t.body], unit: 1 } as unknown as Mount;
}
export type TrikeRider = { root: THREE.Group; /** lean the whole trike + rider into a curve (rotation.z) */ lean: THREE.Group; rider: Rider | null; update(dt: number, speed: number): void; ready: Promise<boolean>; /** 'glb' = the asset lane's Tripo body, 'placeholder' = procedural */ kind(): 'glb' | 'placeholder' | 'loading'; dispose(): void };
/** the user's animal on the trike. The GLB trike of the asset lane (lib/saturn/trike.ts + lib/rider/trikeMount.ts) when it loads, else the procedural placeholder; the rider appears when its model has loaded. */
export function loadTrikeRider(animal: ProfileAnimalId, colour: MemberColorId, look: LookId | null, noRider = false): TrikeRider {
  const root = new THREE.Group(); root.name = 'trikeRider'; const lean = new THREE.Group(); root.add(lean); lean.scale.setScalar(TRIKE_LEN);
  let upd: (dt: number, speed: number) => void = () => undefined; let disp: () => void = () => undefined; let kind: 'glb' | 'placeholder' | 'loading' = 'loading';
  const o: TrikeRider = { root, lean, rider: null, kind: () => kind, update(dt, speed) { upd(dt, speed); o.rider?.update(dt); }, dispose() { o.rider?.dispose(); disp(); }, ready: Promise.resolve(false) };
  o.ready = (async () => {
    let mount: Mount;
    try { const t = await loadTrike(); lean.add(t.root); mount = createTrikeMount(t); upd = (dt, sp) => t.update(dt, sp); disp = () => t.dispose(); kind = 'glb'; }
    catch (e) { console.warn('saturn: the GLB trike could not be loaded, using the placeholder', e); const t = buildPlaceholderTrike(); lean.add(t.root); mount = placeholderMount(t); upd = (dt, sp) => t.update(dt, sp); disp = () => t.dispose(); kind = 'placeholder'; }
    if (noRider) return false;
    try { o.rider = await createRider(animal, colour, look, mount, kind === 'placeholder' ? { lift: 0.0, seatZ: 0.5, tune: { footL: [0.16, 0.3], footR: [-0.16, 0.3] } } : {}); return true; }
    catch (e) { console.warn('saturn: the rider could not be loaded', e); return false; }
  })();
  return o;
}
