// The Saturn LISTENING SEAT (Showtime, owner 2026-12-30): a cushioned honey-wood armchair-bench with a small brass horn speaker on a post, standing on the sand at the right of My Record's bridge foot (the gramophone world's own
// piece: honey wood, cream cushion, brass). One merged vertex-coloured mesh (~1.6k triangles, 1 draw) + the horn flower (1 draw). Faces -z (toward the house) at yaw 0 (its back cushion is local +z). Soft pastel, no glow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bend } from '@/components/meadow/look';
import { SEAT } from '@/lib/saturnplay/config';

const paint = (g: THREE.BufferGeometry, hex: string) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => { g.translate(x, y, z); return g; };
export const SEAT_BOX = { hx: 1.45, hz: 0.8, top: 1.8 };
export function createSaturnSeat(): { group: THREE.Group; dispose(): void } {
  const wood = '#d9a566', woodD = '#c58f4d', cream = '#f6e8c8', creamD = '#ecd8ae', brass = '#d9ad4b', brass2 = '#f0cf7a';
  const body: THREE.BufferGeometry[] = [];
  body.push(paint(at(new THREE.CylinderGeometry(1.5, 1.6, 0.16, 28, 1).scale(1, 1, 0.62), 0, 0.08, 0), woodD)); // a low round base
  body.push(paint(at(new THREE.CapsuleGeometry(0.21, 2.0, 6, 12).rotateZ(Math.PI / 2).scale(1, 1, 2.6), 0, 0.37, 0.02), wood)); // the frame (a rounded pillow, no hard corners)
  body.push(paint(at(new THREE.CapsuleGeometry(0.34, 2.0, 4, 10).rotateZ(Math.PI / 2).scale(1, 1, 1.5), 0, 0.84, 0.02), cream)); // the seat cushion
  body.push(paint(at(new THREE.CapsuleGeometry(0.42, 1.8, 4, 10).rotateZ(Math.PI / 2).scale(1, 1, 0.65), 0, 1.35, 0.5), creamD)); // the back cushion (the back is +z; it faces -z)
  for (const sx of [-1, 1]) { body.push(paint(at(new THREE.CapsuleGeometry(0.2, 0.62, 4, 8).scale(1, 1, 1.6), sx * 1.34, 0.98, 0.04), wood)); body.push(paint(at(new THREE.SphereGeometry(0.07, 8, 6), sx * 0.7, 1.34, 0.18), brass)); }
  body.push(paint(at(new THREE.CylinderGeometry(0.045, 0.06, 1.55, 8), 1.86, 0.78, 0.2), brass)); // the speaker's post, beside the right arm
  body.push(paint(at(new THREE.SphereGeometry(0.1, 10, 8), 1.86, 1.58, 0.2), brass2));
  const horn = new THREE.LatheGeometry([[0.03, 0], [0.07, 0.1], [0.17, 0.26], [0.34, 0.42], [0.46, 0.52]].map(([x, y]) => new THREE.Vector2(x, y)), 14); horn.rotateX(-Math.PI / 2 + 0.35); horn.translate(1.86, 1.62, 0.08); // a small brass horn flower aimed at the viewer side
  const m1 = new THREE.Mesh(mergeGeometries(body)!, bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'seat')); m1.name = 'seat-body';
  const m2 = new THREE.Mesh(paint(horn, brass2), bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'seat2')); m2.name = 'seat-horn';
  const group = new THREE.Group(); group.name = 'listening-seat'; group.add(m1, m2); group.position.set(SEAT.x, 0.02, SEAT.z); group.rotation.y = SEAT.yaw;
  return { group, dispose() { for (const m of [m1, m2]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } } };
}
