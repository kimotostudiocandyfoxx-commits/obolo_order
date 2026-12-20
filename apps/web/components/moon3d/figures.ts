import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL, toonMat } from './paint';

/**
 * Simple low-poly stand-ins, one merged mesh (vertex colours) = one draw call each. The friends fly on a little cloud; they are chibi-like
 * (big round head, small body). The player and Bati are the real ones when the assets load (see avatar.ts); these are the fallback.
 */
const paint = (g: THREE.BufferGeometry, hex: string | THREE.Color) => {
  const c = new THREE.Color(hex as THREE.ColorRepresentation);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
};
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { g.scale(sx, sy, sz); g.translate(x, y, z); return g; };

export function chibiGeometry(colour: string, hair: string): THREE.BufferGeometry {
  const skin = '#ffe2c6';
  const parts = [
    paint(at(new THREE.CylinderGeometry(0.17, 0.21, 0.34, 10), 0, 0.33, 0), colour),
    paint(at(new THREE.SphereGeometry(0.29, 14, 10), 0, 0.72, 0), skin),
    paint(at(new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 0.74, -0.02), hair),
    paint(at(new THREE.SphereGeometry(0.035, 6, 4), -0.1, 0.7, 0.26), '#3a2a2a'),
    paint(at(new THREE.SphereGeometry(0.035, 6, 4), 0.1, 0.7, 0.26), '#3a2a2a'),
    paint(at(new THREE.SphereGeometry(0.045, 6, 4), -0.17, 0.62, 0.22, 1, 0.7, 0.4), '#ffaab0'),
    paint(at(new THREE.SphereGeometry(0.045, 6, 4), 0.17, 0.62, 0.22, 1, 0.7, 0.4), '#ffaab0'),
    paint(at(new THREE.SphereGeometry(0.06, 6, 5), -0.2, 0.33, 0.04), skin),
    paint(at(new THREE.SphereGeometry(0.06, 6, 5), 0.2, 0.33, 0.04), skin),
    paint(at(new THREE.SphereGeometry(0.2, 8, 5), 0, 0.07, 0, 1.2, 0.5, 1), '#ffffff'),
    paint(at(new THREE.SphereGeometry(0.14, 8, 5), -0.2, 0.1, 0.03, 1, 0.55, 1), '#f4f8ff'),
    paint(at(new THREE.SphereGeometry(0.14, 8, 5), 0.2, 0.1, -0.02, 1, 0.55, 1), '#f4f8ff'),
  ];
  const m = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return m;
}
const HAIR = ['#4a3426', '#2f2a3a', '#8a5a34', '#c98a52', '#5a3b52', '#2d3b48'];
export function buildFriendMesh(id: string, colour: string): THREE.Mesh {
  let h = 0;
  for (const c of id) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  const m = new THREE.Mesh(chibiGeometry(colour, HAIR[h % HAIR.length]), toonMat({ vertexColors: true }));
  m.userData.tris = (m.geometry.index?.count ?? 0) / 3;
  return m;
}

/** the player's fallback (a warm yellow chibi without the cloud: it stands / walks) */
export function buildPlayerStandIn(): THREE.Mesh {
  const g = chibiGeometry('#f3c64f', '#3b2a22');
  const m = new THREE.Mesh(g, toonMat({ vertexColors: true }));
  m.position.y = -0.06; // the cloud is part of the geometry: sink it
  return m;
}

/** Bati stand-in: a round golden-brown ball with short spikes (a soft look-alike of the painted Bati), dark face */
export function buildBatiStandIn(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [paint(at(new THREE.SphereGeometry(0.3, 12, 9), 0, 0.3, 0), '#7a4a2a')];
  const spike = new THREE.ConeGeometry(0.055, 0.2, 5);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 46; i++) {
    const y = 1 - (i + 0.5) / 23, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
    const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    if (d.z > 0.55 && Math.abs(d.x) < 0.7 && d.y > -0.2 && d.y < 0.5) continue; // keep the face clear
    const s = spike.clone();
    s.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d));
    s.translate(d.x * 0.36, 0.3 + d.y * 0.36, d.z * 0.36);
    parts.push(paint(s, i % 3 ? '#e8a63a' : '#f2c25a'));
  }
  parts.push(paint(at(new THREE.SphereGeometry(0.2, 10, 8), 0, 0.28, 0.17, 1, 0.85, 0.7), '#6a4030'));
  parts.push(paint(at(new THREE.SphereGeometry(0.035, 6, 4), -0.07, 0.31, 0.34), '#ffffff'));
  parts.push(paint(at(new THREE.SphereGeometry(0.035, 6, 4), 0.07, 0.31, 0.34), '#ffffff'));
  parts.push(paint(at(new THREE.SphereGeometry(0.02, 5, 4), -0.07, 0.31, 0.365), '#201010'));
  parts.push(paint(at(new THREE.SphereGeometry(0.02, 5, 4), 0.07, 0.31, 0.365), '#201010'));
  parts.push(paint(at(new THREE.SphereGeometry(0.03, 6, 4), -0.13, 0.24, 0.31, 1, 0.7, 0.4), '#ff9aa0'));
  parts.push(paint(at(new THREE.SphereGeometry(0.03, 6, 4), 0.13, 0.24, 0.31, 1, 0.7, 0.4), '#ff9aa0'));
  const m = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  spike.dispose();
  return new THREE.Mesh(m, toonMat({ vertexColors: true }));
}
export const tris = (o: THREE.Object3D) => { let n = 0; o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3 * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1); } }); return n; };
export { PAL };
