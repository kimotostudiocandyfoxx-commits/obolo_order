// Soft layered clouds shared by the sky and the race scenes (the cloud sea the courses stand in): a cluster of 4 blobs shaded cream on top and lilac under the belly, no glow; one geometry, instanced. Procedural, cost 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const plainG = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };
export function puffCluster(seg: [number, number] = [8, 5]): THREE.BufferGeometry {
  const blobs: [number, number, number, number][] = [[0, 0, 0, 1], [1.3, -0.15, 0.3, 0.78], [-1.25, -0.1, -0.2, 0.82], [0.35, 0.45, -0.45, 0.7]]; const top = new THREE.Color('#fffaf4'), bot = new THREE.Color('#e3d1ea'), k = new THREE.Color(); const gs: THREE.BufferGeometry[] = [];
  for (const [x, y, z, r] of blobs) { const g = new THREE.SphereGeometry(r, seg[0], seg[1]).translate(x, y, z); const n = g.attributes.position.count, cs = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(1, (g.attributes.position.getY(i) + 1) / 2.2)); k.copy(bot).lerp(top, t); cs[i * 3] = k.r; cs[i * 3 + 1] = k.g; cs[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); gs.push(plainG(g)); }
  return mergeGeometries(gs)!;
}
/** a pastel striped EGG HILL (the XC2 sheet's candy hills): a stretched sphere banded in soft stripes, vertex coloured */
export function eggHill(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 10, 8).scale(1, 1.25, 1).translate(0, 0.6, 0); const n = g.attributes.position.count, cs = new Float32Array(n * 3); const bands = ['#f3d4dc', '#fbeacb', '#cfe6d6', '#d9d1ee'].map((h) => new THREE.Color(h));
  for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i); const c = bands[Math.max(0, Math.min(3, Math.floor((y + 0.7) / 0.5))) % 4]; cs[i * 3] = c.r; cs[i * 3 + 1] = c.g; cs[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); return plainG(g);
}
/** a round or cone TREE with a brown trunk (vertex colours: trunk fixed, the crown white so an instance colour tints it) */
export function treeGeo(kind: 'round' | 'cone'): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.16, 0.22, 1.2, 5).translate(0, 0.6, 0); const crown = kind === 'round' ? new THREE.SphereGeometry(1.15, 8, 6).scale(1, 0.95, 1).translate(0, 2.0, 0) : new THREE.ConeGeometry(1.0, 3.0, 7).translate(0, 2.4, 0);
  const paint = (g: THREE.BufferGeometry, hex: string) => { const k = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return plainG(g); };
  return mergeGeometries([paint(trunk, '#9a7350'), paint(crown, '#ffffff')])!;
}

/** a seamless painted cloud-billow texture for the cloud sea plane (cream / white / lilac / blush blotches, wrap-around drawn); `repeat` tiles across the plane. Canvas, cost 0. */
export function seaTexture(repeat: number, seed = 3): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; let a = seed * 2654435761 >>> 0; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  g.fillStyle = '#f3e6ee'; g.fillRect(0, 0, S, S);
  const cols: [number, number, number][] = [[255, 252, 247], [250, 240, 236], [214, 196, 232], [240, 200, 218], [255, 255, 255]];
  for (let i = 0; i < 150; i++) { const x = r() * S, y = r() * S, rad = 18 + r() * 52, [R, G, B] = cols[Math.floor(r() * cols.length)], al = 0.24 + r() * 0.3; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const cx = x + ox, cy = y + oy; if (cx < -rad || cx > S + rad || cy < -rad || cy > S + rad) continue; const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad); gr.addColorStop(0, `rgba(${R},${G},${B},${al})`); gr.addColorStop(1, `rgba(${R},${G},${B},0)`); g.fillStyle = gr; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4; return t;
}
