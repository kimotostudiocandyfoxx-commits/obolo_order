import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** the snow sled STAND-IN (procedural, ¥0): a cream-pink body with a curled front and two runners. The real vehicle (book-cover sled / snowball / skate ... ) is picked from the concept rounds and becomes a Tripo body + the existing Bati face. */
export type Sled = { root: THREE.Group; setRidden(on: boolean, k: number): void; lean(roll: number): void; tris(): number; dispose(): void };
const paint = (g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export function createSled(): Sled {
  const P: THREE.BufferGeometry[] = [];
  const body = new THREE.BoxGeometry(2.2, 0.5, 3.4).toNonIndexed(); body.translate(0, 0.55, 0); P.push(paint(body, '#f3d6e6'));
  const rim = new THREE.BoxGeometry(2.3, 0.14, 3.5).toNonIndexed(); rim.translate(0, 0.86, 0); P.push(paint(rim, '#fbf8fb'));
  const curl = new THREE.BoxGeometry(2.0, 0.45, 0.8).toNonIndexed(); curl.rotateX(0.7); curl.translate(0, 0.95, 1.9); P.push(paint(curl, '#e7bcd4'));
  for (const x of [-0.85, 0.85]) { const r = new THREE.BoxGeometry(0.16, 0.16, 3.8).toNonIndexed(); r.translate(x, 0.12, 0); P.push(paint(r, '#8b6a66')); const st = new THREE.BoxGeometry(0.14, 0.3, 0.14).toNonIndexed(); st.translate(x, 0.28, 0.9); P.push(paint(st, '#8b6a66')); const st2 = st.clone(); st2.translate(0, 0, -1.8); P.push(st2); }
  const ribbon = new THREE.BoxGeometry(0.3, 0.06, 1.3).toNonIndexed(); ribbon.translate(0, 0.9, -2.2); P.push(paint(ribbon, '#b9a6dd'));
  const g = mergeGeometries(P, false)!; g.computeVertexNormals(); const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); mesh.name = 'sled';
  const root = new THREE.Group(); root.add(mesh);
  return { root, setRidden(on, k) { root.visible = true; const s = on ? 1 : 0.55 + 0.45 * k; root.scale.setScalar(s); }, lean(roll) { mesh.rotation.z = roll; }, tris: () => g.attributes.position.count / 3, dispose() { g.dispose(); (mesh.material as THREE.Material).dispose(); } };
}
