// The Mars POPCORN CART Bati as a rider MOUNT (form 'popcart'; owner 2027-01-02, sheet marsV2 top-right): the pink jelly Bati in front, a striped popcorn tub behind it with a seat hollow, four wheels that TURN with the road, and a striped awning.
// The awning is its own part (public/mars/bati-awning.glb): its posts are stretched to the rider (rabbit ears, deer antlers), and it is taken away whenever it would stand between the camera and the animal or the road ahead (the riding camera looks down from behind).
// Models: scripts/marsplay/models.mjs (front +z, base y = 0). Independent of the Mars world's look. Same Mount shape as plutoPenguinMount.ts, the rider code runs on it unchanged.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Mount, Rider } from './rider';

export const CART = {
  url: '/mars/bati-cart.glb', awningUrl: '/mars/bati-awning.glb',
  /** the cart's length in mount units (one figure is about 0.95) */
  length: 1.45,
  /** seat hollow centre (model units, length 1, z forward) and how deep the hips go below its floor (negative = above: a cushion of popcorn): the animal sits IN the popcorn */
  seat: { x: 0, z: -0.2, floor: 0.37, sink: -0.025 },
  /** wheel radius (model units) */
  wheelR: 0.13,
  awning: { /** scale of the roof */ sx: 1.0, sy: 0.95, sz: 1.1, z: -0.215, /** the posts stand in the popcorn here (model units of the cart) */ base: 0.34, /** model height where the scallops end: below it only posts and curtains, they stretch */ split: 0.5, /** free air between the tallest point of the rider and the scallops (mount units) */ air: 0.07, minPost: 0.62 },
} as const;

/** how far a wheel turns (rad) for a move (dx, dz) of a cart heading (fx, fz) unit vector: only the part along the heading rolls, backwards turns backwards. Pure, tested */
export const wheelTurn = (dx: number, dz: number, fx: number, fz: number, radius: number): number => (radius > 1e-6 ? (dx * fx + dz * fz) / radius : 0);
/** does the straight line camera -> target go through the awning's roof slab (centre c, half sizes hx / hz, between y0 and y1; all in the mount's own frame)? Pure, tested */
export function roofBlocks(cam: readonly [number, number, number], target: readonly [number, number, number], roof: { z: number; hx: number; hz: number; y0: number; y1: number }): boolean {
  let a = 0, b = 1; const ax = [[cam[0], target[0], -roof.hx, roof.hx], [cam[1], target[1], roof.y0, roof.y1], [cam[2], target[2], roof.z - roof.hz, roof.z + roof.hz]] as const;
  for (const [p, q, lo, hi] of ax) { const d = q - p; if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; } const t0 = (lo - p) / d, t1 = (hi - p) / d; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); if (a > b) return false; }
  return true;
}

export type CartMount = Mount & {
  wheels: THREE.Object3D[]; awning: THREE.Group | null;
  /** stretch the awning's posts so the scallops clear this rider (call once the rider exists) */ fit(rider: Rider): number;
  /** call each frame with the camera: decides if the awning may be shown (eased in `tick`) */ look(camera: THREE.Camera): void;
  /** 0 = gone, 1 = shown */ awningShown(): number;
};
const lam = (map: THREE.Texture | null): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ map });
const mapOf = (m: THREE.Mesh) => (m.material as THREE.MeshStandardMaterial).map;
/** one normal per position: the exporter splits vertices at the texture seams, which shows as facets under light */
function smooth(g: THREE.BufferGeometry): void {
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, m = new Map<string, THREE.Vector3>(), v = new THREE.Vector3(); const k = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(n, i); const q = m.get(k(i)); if (q) q.add(v); else m.set(k(i), v.clone()); }
  for (let i = 0; i < p.count; i++) { v.copy(m.get(k(i))!).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
}
export async function createCartMount(): Promise<CartMount> {
  const L = CART.length; const [cart, roofGltf] = await Promise.all([new GLTFLoader().loadAsync(CART.url), new GLTFLoader().loadAsync(CART.awningUrl).catch(() => null)]);
  const root = new THREE.Group(); root.name = 'popcornCartBati'; const carrier = new THREE.Group(); carrier.name = 'popcornCartBody'; root.add(carrier); const axles = new THREE.Group(); axles.name = 'wheels'; root.add(axles);
  const body: THREE.Mesh[] = [], wheels: THREE.Object3D[] = [], own: THREE.Mesh[] = []; let shared: THREE.MeshLambertMaterial | null = null; const list: THREE.Mesh[] = []; cart.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) list.push(o as THREE.Mesh); });
  for (const m of list) { const at = m.position.clone(); smooth(m.geometry); shared ??= lam(mapOf(m)); m.material = shared; m.frustumCulled = false; m.scale.setScalar(L); m.position.copy(at.multiplyScalar(L)); own.push(m); if (/^wheel/.test(m.name)) { axles.add(m); wheels.push(m); } else { carrier.add(m); body.push(m); } }
  root.updateMatrixWorld(true); const box = new THREE.Box3(); for (const m of body) box.union(new THREE.Box3().setFromObject(m)); const size = box.getSize(new THREE.Vector3());
  const seatNode = new THREE.Object3D(); seatNode.name = 'riderSeat'; seatNode.position.set(CART.seat.x * L, (CART.seat.floor - CART.seat.sink) * L, CART.seat.z * L); carrier.add(seatNode);

  // the awning: roof as made, posts stretched by fit(); one dissolve uniform (a fine screen door, no transparency sorting)
  const A = CART.awning; let awning: THREE.Group | null = null; const show = { value: 1 }; let want = 1; const roof = { z: A.z * L, hx: 0, hz: 0, y0: 0, y1: 0 }; let roofMesh: THREE.Mesh | null = null, src: Float32Array | null = null;
  roofGltf?.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !roofMesh) roofMesh = o as THREE.Mesh; });
  const stretch = (post: number) => { if (!roofMesh || !src) return; const p = (roofMesh as THREE.Mesh).geometry.attributes.position; let top = 0; for (let i = 0; i < p.count; i++) { const y = src[i * 3 + 1]; const yy = y < A.split ? (y / A.split) * post : post + (y - A.split) * A.sy; top = Math.max(top, yy); p.setXYZ(i, src[i * 3] * A.sx, yy, src[i * 3 + 2] * A.sz); } p.needsUpdate = true; smooth((roofMesh as THREE.Mesh).geometry); (roofMesh as THREE.Mesh).geometry.computeBoundingBox(); roof.y0 = A.base * L + post; roof.y1 = A.base * L + top; };
  if (roofMesh) {
    const rm = roofMesh as THREE.Mesh; { const p = rm.geometry.attributes.position; src = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) src.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); /* the file is interleaved */ rm.geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(src), 3)); } const mat = lam(mapOf(rm)); mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = (sh) => { sh.uniforms.uShow = show; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShow;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float n = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy / 2.0), vec2(0.06711056, 0.00583715)))); if (uShow < 0.999 && uShow <= n) discard; }'); }; mat.customProgramCacheKey = () => 'cartAwning';
    rm.material = mat; rm.frustumCulled = false; rm.position.set(0, 0, 0); awning = new THREE.Group(); awning.name = 'cartAwning'; awning.add(rm); awning.position.set(0, A.base * L, A.z * L); carrier.add(awning); stretch(0.95);
    const b = (rm.geometry.boundingBox as THREE.Box3); roof.hx = (b.max.x - b.min.x) / 2; roof.hz = (b.max.z - b.min.z) / 2; own.push(rm);
  }
  let t = 0, first = true; const now = new THREE.Vector3(), last = new THREE.Vector3(), q = new THREE.Quaternion(), f = new THREE.Vector3(), sc = new THREE.Vector3(), c3 = new THREE.Vector3(), w3 = new THREE.Vector3();
  const bati = {
    root, real: true, error: null,
    tick: (dt: number) => {
      t += dt; root.getWorldPosition(now); root.getWorldQuaternion(q); root.getWorldScale(sc); f.set(0, 0, 1).applyQuaternion(q); const fl = Math.hypot(f.x, f.z) || 1; if (first) { last.copy(now); first = false; }
      const dx = now.x - last.x, dz = now.z - last.z, step = Math.hypot(dx, dz); last.copy(now); if (step < 3 * sc.x) { const a = wheelTurn(dx, dz, f.x / fl, f.z / fl, CART.wheelR * L * sc.x); for (const w of wheels) w.rotation.x = (w.rotation.x + a) % (Math.PI * 2); } // a teleport does not spin the wheels
      const sp = dt > 0 ? Math.min(1, step / dt / (4 * sc.x)) : 0; carrier.position.y = Math.sin(t * 9) * 0.006 * sp + Math.sin(t * 1.7) * 0.004; carrier.rotation.z = Math.sin(t * 6.1) * 0.006 * sp; carrier.scale.set(1 + Math.sin(t * 1.4) * 0.004, 1 - Math.sin(t * 1.7) * 0.005, 1 + Math.sin(t * 1.4) * 0.004);
      const k = 1 - Math.exp(-dt * 9); show.value += (want - show.value) * k; if (Math.abs(want - show.value) < 0.02) show.value = want; if (awning) awning.visible = show.value > 0.01;
    },
    dispose: () => { for (const m of own) { m.geometry.dispose(); const mt = m.material as THREE.Material; mt.dispose(); } },
  };
  return {
    bati, form: 'popcart', root, seatNode, box, width: size.x, length: size.z, bodyMeshes: body, unit: 1, wheels, awning, awningShown: () => show.value,
    fit(rider) {
      root.updateMatrixWorld(true); let top = -Infinity; const v = new THREE.Vector3(); rider.animal.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (!m.isMesh) return; m.skeleton?.update(); const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i); if (m.isSkinnedMesh) m.applyBoneTransform(i, v); top = Math.max(top, root.worldToLocal(m.localToWorld(v)).y); } });
      if (Number.isFinite(top)) stretch(Math.max(A.minPost, top + A.air - A.base * L)); return top;
    },
    look(camera) {
      if (!awning) return; root.updateMatrixWorld(true); root.worldToLocal(camera.getWorldPosition(c3)); const cam = [c3.x, c3.y, c3.z] as const; seatNode.getWorldPosition(w3); root.worldToLocal(w3); const grown = { ...roof, hx: roof.hx * 1.04, hz: roof.hz * 1.04 };
      const points: [number, number, number][] = [[w3.x, w3.y + 0.1, w3.z], [w3.x, w3.y + 0.45, w3.z], [w3.x, roof.y0 - A.air, w3.z]]; if (cam[2] < w3.z) for (const z of [1.6, 3, 5, 8]) points.push([0, 0, z]); // the road ahead matters only when looking from behind
      want = points.some((p) => roofBlocks(cam, p, grown)) ? 0 : 1;
    },
  };
}
