import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bend } from '@/components/meadow/look';

/**
 * The Neptune Bati STAND-IN (the real sea form is decided by the sheets neptV1..V4): the pink glossy jelly Bati as a round chubby blob with a curled tuft, big dark eyes, rosy cheeks, a tiny cat mouth, the round gold-rimmed sunglasses,
 * two side fins and tail flukes (the only animated part: it waves while swimming). Unit size: about 1.2 long; the scene scales it. 2 draws (body merged, tail), no second face.
 */
export type BatiStandin = { root: THREE.Group; seat: THREE.Object3D; update(t: number, speed: number, yawRate: number): void; tris(): number; dispose(): void };
const col = (g: THREE.BufferGeometry, c: string): THREE.BufferGeometry => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const sph = (r: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, c: string, seg = 14): THREE.BufferGeometry => { const g = new THREE.SphereGeometry(r, seg, 10).toNonIndexed(); g.scale(sx, sy, sz); g.translate(x, y, z); return col(g, c); };
const ring = (r: number, tube: number, x: number, y: number, z: number, c: string): THREE.BufferGeometry => { const g = new THREE.TorusGeometry(r, tube, 6, 16).toNonIndexed(); g.translate(x, y, z); return col(g, c); };
export function createBatiStandin(): BatiStandin {
  const root = new THREE.Group(); root.name = 'batiStandin'; const P: THREE.BufferGeometry[] = [];
  P.push(sph(0.5, 1, 0.9, 1.2, 0, 0.5, 0, '#f4a3bd', 18)); P.push(sph(0.34, 0.9, 0.8, 0.5, 0, 0.38, 0.42, '#fbe4dc')); // body, cream belly
  for (const s of [-1, 1]) { P.push(sph(0.16, 0.5, 0.25, 1, s * 0.54, 0.4, 0.1, '#f6b6cb', 8)); P.push(sph(0.12, 1, 1, 0.5, s * 0.2, 0.62, 0.55, '#f07f9f', 8)); } // fins, cheeks
  for (const s of [-1, 1]) { P.push(sph(0.07, 1, 1.15, 0.6, s * 0.2, 0.78, 0.6, '#3a3340', 8)); P.push(ring(0.14, 0.018, s * 0.2, 0.78, 0.63, '#d9b45a')); } // eyes + glasses rims
  const lens = (s: number) => { const g = new THREE.CircleGeometry(0.13, 14).toNonIndexed(); g.translate(s * 0.2, 0.78, 0.636); return col(g, '#3a3340'); }; P.push(lens(-1), lens(1));
  const bridge = new THREE.BoxGeometry(0.14, 0.02, 0.02).toNonIndexed(); bridge.translate(0, 0.8, 0.635); P.push(col(bridge, '#d9b45a'));
  const mouth = new THREE.TorusGeometry(0.035, 0.008, 4, 8, Math.PI).toNonIndexed(); mouth.rotateZ(Math.PI); mouth.translate(0, 0.62, 0.6); P.push(col(mouth, '#a8506a'));
  const tuft = new THREE.TorusGeometry(0.09, 0.03, 6, 10, Math.PI * 1.5).toNonIndexed(); tuft.translate(0.02, 1.04, 0.08); P.push(col(tuft, '#f4a3bd'));
  const merged = mergeGeometries(P, false)!; merged.computeVertexNormals(); const body = new THREE.Mesh(merged, bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'sea-bati')); body.name = 'batiBody'; root.add(body);
  const tail = new THREE.Group(); tail.position.set(0, 0.5, -0.58); root.add(tail);
  const tg = mergeGeometries([sph(0.22, 1.2, 0.18, 0.7, -0.2, 0, -0.1, '#f6b6cb', 8), sph(0.22, 1.2, 0.18, 0.7, 0.2, 0, -0.1, '#f6b6cb', 8)], false)!; tg.computeVertexNormals(); tail.add(new THREE.Mesh(tg, bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'sea-bati-tail')));
  const seat = new THREE.Object3D(); seat.position.set(0, 0.98, -0.12); root.add(seat);
  return {
    root, seat,
    update(t, speed, yawRate) { tail.rotation.y = Math.sin(t * (3 + speed)) * (0.15 + Math.min(0.4, speed * 0.06)); body.rotation.z = -Math.max(-1, Math.min(1, yawRate / 0.9)) * 0.12; body.position.y = Math.sin(t * 1.6) * 0.03; },
    tris() { let n = 0; root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return Math.round(n); },
    dispose() { root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); },
  };
}
