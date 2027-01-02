// The two Uranus Bati candidates as rider MOUNTS (owner 2027-01-02: BOTH of uranusV1 top-left and bottom-left were built in 3D; the owner PICKED THE TOP, the saucer stays only behind ?bati=saucer): form 'uranustop' = the SPINNING TOP (tall jelly dome, brass tip, a narrow cream ring with stars), form 'uranussaucer' = the
// SAUCER (low dome and belly, a wide lilac / cream ring with gold studs). Body = Tripo (uranusTB1 / TB2, body alone, no glasses: the engine mounts them, GLASSES_TUNE). The RING is a separate mesh painted with the strips of uranusV3, so it turns
// slowly while the face stays forward; the pearl clasp stays at the front. Same Mount shape as plutoPenguinMount.ts. A lathe stand-in in the same colours is used while the model is missing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Mount } from './rider';

export type UranusBati = 'top' | 'saucer';
export type UranusForm = 'uranustop' | 'uranussaucer';
export const uranusForm = (k: UranusBati): UranusForm => (k === 'top' ? 'uranustop' : 'uranussaucer');
type Spec = {
  url: string; /** model face -> +z */ faceYaw: number; /** body width WITHOUT the wings, mount units (a figure is about 0.95) */ width: number;
  /** ring: height (fraction of the body height), outer radius (x the body's radius there), thickness, turn speed (rad/s), lean (rad) */ ringY: number; ringOut: number; ringH: number; spin: number; lean: number; strip: string;
  /** the seat: z behind the middle (fraction of the body width), how far the hips sink below the surface */ seatZ: number; sink: number; /** half width of the seat cushion (x the body width) */ cushion: number; /** float height of the lowest point */ hover: number;
  /** stand-in outline: [radius, height] with the body width 1 */ profile: readonly (readonly [number, number])[]; /** stand-in eyes: half distance, height, radius */ eye: readonly [number, number, number];
};
export const URANUS_BATI: Record<UranusBati, Spec> = {
  top: {
    url: '/uranus-balloon/bati-top.glb', faceYaw: -Math.PI / 2, width: 1.04, ringY: 0.33, ringOut: 1.5, ringH: 0.075, spin: 0.5, lean: 0.05, strip: '/uranus-balloon/ring-top.webp', seatZ: -0.19, sink: 0.085, cushion: 0.14, hover: 0.1,
    profile: [[0.001, 0], [0.06, 0.03], [0.07, 0.1], [0.2, 0.16], [0.4, 0.3], [0.5, 0.5], [0.48, 0.7], [0.36, 0.88], [0.18, 0.97], [0.001, 1]], eye: [0.22, 0.58, 0.07],
  },
  saucer: {
    url: '/uranus-balloon/bati-saucer.glb', faceYaw: -Math.PI / 2, width: 1.18, ringY: 0.24, ringOut: 1.64, ringH: 0.085, spin: 0.35, lean: 0.03, strip: '/uranus-balloon/ring-saucer.webp', seatZ: -0.21, sink: 0.07, cushion: 0.13, hover: 0.22,
    profile: [[0.001, 0], [0.2, 0.02], [0.4, 0.1], [0.49, 0.2], [0.48, 0.3], [0.38, 0.45], [0.2, 0.55], [0.001, 0.58]], eye: [0.19, 0.27, 0.06],
  },
};
export const uranusBatiFromQuery = (d: UranusBati = 'top'): UranusBati => { const v = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('bati'); return v === 'top' || v === 'saucer' ? v : d; };
const query = (key: string, kind: string): number | null => { if (typeof window === 'undefined') return null; for (const p of (new URLSearchParams(window.location.search).get(key) ?? '').split(',')) { const [k, v] = p.split(':'); if (k === kind && v && Number.isFinite(Number(v))) return Number(v); } return null; };

const RIM_U = 0.215;
/** a flat ring with a rounded rim; u = angle, v = 1 at the inner top edge -> 0 at the outer edge, the rim and the underside reuse plain cream / lilac texels (pure geometry) */
export function ringGeometry(rIn: number, rOut: number, h: number, rim: readonly [number, number] = [0.84, 0.64], seg = 44): THREE.BufferGeometry {
  // profile points: [radius, y, v, plain]; plain points sample ONE texel column of the strip (a clean cream / lilac rim instead of the stars and studs smeared over it)
  const e = h * 0.35, [cream, lilac] = rim; const P: [number, number, number, boolean?][] = [[rIn, h * 0.3, 0], [rIn + (rOut - rIn) * 0.5, h * 0.5, 0.5], [rOut - e, h * 0.5, 0.97], [rOut - e, h * 0.5, cream, true], [rOut, h * 0.16, cream, true], [rOut, h * 0.16, lilac, true], [rOut, -h * 0.16, lilac, true], [rOut, -h * 0.16, cream, true], [rOut - e, -h * 0.5, cream, true], [rIn, -h * 0.3, cream, true]];
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; const n = P.length;
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; for (const [r, y, v, plain] of P) { pos.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push(plain ? RIM_U : i / seg, 1 - v); } }
  for (let i = 0; i < seg; i++) for (let k = 0; k + 1 < n; k++) { const a = i * n + k, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const ny = g.attributes.normal.getY(1); if (ny < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
const std = (hex: string, rough = 0.35): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0 });
/** stand-in body, width 1, face +z */
function standIn(s: Spec): THREE.Group {
  const g = new THREE.Group(); const pink = std('#f7b9c8', 0.3); g.add(new THREE.Mesh(new THREE.LatheGeometry(s.profile.map(([r, y]) => new THREE.Vector2(r, y)), 28), pink));
  const top = s.profile[s.profile.length - 1][1], S = new THREE.SphereGeometry(1, 12, 9); const add = (m: THREE.Material, x: number, y: number, z: number, a: number, b: number, c: number) => { const o = new THREE.Mesh(S, m); o.position.set(x, y, z); o.scale.set(a, b, c); g.add(o); };
  add(pink, 0, top + 0.05, 0.1, 0.17, 0.11, 0.14); add(pink, 0.08, top + 0.14, 0.08, 0.08, 0.08, 0.08);
  for (const sd of [1, -1]) { const [ex, ey, er] = s.eye; add(std('#2a1b20', 0.2), sd * ex, ey, 0.43, er, er * 1.1, er * 0.5); add(std('#fbd3dc'), sd * 0.56, ey - 0.02, -0.04, 0.12, 0.09, 0.04); }
  return g;
}

/** the painted eyes turn into plain jelly (the sunglasses always cover them from the front; from the side they would show behind the lenses). Dark pixels on the front half away from the mouth, in the model's own frame (the Tripo models face +x) */
function eyesOff(m: THREE.MeshStandardMaterial, u: { uEyes: { value: number } }): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uEyes = u.uEyes;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;\nuniform float uEyes;').replace('#include <map_fragment>', `#include <map_fragment>
      { float sideEye = smoothstep(0.07, 0.085, abs(vOb.z)) * step(0.1, vOb.x); float dark = 1.0 - smoothstep(0.3, 0.52, diffuseColor.g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.6, 0.66), uEyes * sideEye * dark); }`);
  };
  m.customProgramCacheKey = () => 'uranusBatiEyes';
}

export async function createUranusMount(which: UranusBati): Promise<Mount & { kind: 'glb' | 'standin'; ring: THREE.Object3D; setEyesHidden(on: boolean): void }> {
  const s = URANUS_BATI[which]; const root = new THREE.Group(); root.name = `${which}Bati`; const carrier = new THREE.Group(); carrier.name = `${which}BatiBody`; root.add(carrier);
  let model: THREE.Object3D; let kind: 'glb' | 'standin' = 'glb';
  try { model = (await new GLTFLoader().loadAsync(s.url)).scene; model.rotation.y = query('glbyaw', which) ?? s.faceYaw; } catch { model = standIn(s); kind = 'standin'; }
  carrier.add(model); model.updateMatrixWorld(true);
  const off = { uEyes: { value: 1 } }; const meshes: THREE.Mesh[] = []; model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { meshes.push(m); m.frustumCulled = false; const mt = m.material as THREE.MeshStandardMaterial; if (mt.isMeshStandardMaterial) { mt.roughness = 0.42; mt.metalness = 0; if (kind === 'glb') eyesOff(mt, off); } } });
  // the wings are part of the model: the body's own width is its LENGTH (the body is round, the wings stick out sideways)
  let b = new THREE.Box3().setFromObject(model); const k = s.width / (b.max.z - b.min.z); model.scale.setScalar(k); model.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(model); const c = b.getCenter(new THREE.Vector3()); model.position.add(new THREE.Vector3(-c.x, -b.min.y, -c.z)); root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
  // ---- the ring: the body's radius at the ring height is measured in 6 directions, the ring dips a little into the jelly all round
  const y = (query('ringy', which) ?? s.ringY) * size.y; const ray = new THREE.Raycaster(); const rad = (dx: number, dz: number): number => { ray.set(new THREE.Vector3(dx * 9, y, dz * 9), new THREE.Vector3(-dx, 0, -dz)); const h = ray.intersectObjects(meshes, false)[0]; return h ? Math.hypot(h.point.x, h.point.z) : s.width / 2; };
  const d = Math.SQRT1_2; const rs = [rad(0, 1), rad(0, -1), rad(d, d), rad(-d, d), rad(d, -d), rad(-d, -d)]; const rBody = Math.min(...rs), rMax = Math.max(...rs); const rOut = rMax * (query('ringo', which) ?? s.ringOut);
  const tex = new THREE.TextureLoader().load(s.strip); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
  const tilt = new THREE.Group(); tilt.name = 'batiRing'; tilt.position.y = y; tilt.rotation.x = s.lean; carrier.add(tilt);
  const ring = new THREE.Mesh(ringGeometry(rBody * 0.96, rOut, s.ringH, which === 'top' ? [0.84, 0.64] : [0.77, 0.875]), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.06, roughness: 0.8 })); ring.frustumCulled = false; tilt.add(ring);
  const pr = which === 'top' ? 0.095 : 0.09; const pearl = new THREE.Group(); pearl.position.set(0, which === 'top' ? 0 : -0.02, rOut - 0.01); tilt.add(pearl);
  const gold = std('#d9ac5c', 0.45); const rim = new THREE.Mesh(new THREE.TorusGeometry(pr, pr * 0.2, 8, 24), gold); const ball = new THREE.Mesh(new THREE.SphereGeometry(pr * 0.94, 18, 12), std('#eadcf3', 0.25)); ball.scale.z = 0.6; pearl.add(rim, ball);
  if (which === 'saucer') { const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 6, 4), gold, 16); const m = new THREE.Matrix4(); for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * Math.PI * 2; im.setMatrixAt(i, m.makeTranslation(Math.cos(a) * rOut, 0, Math.sin(a) * rOut)); } im.frustumCulled = false; ring.add(im); }
  // ---- the seat: behind the tuft, on the flat of the back
  // (the models have a deep hollow there: it is filled with a soft jelly cushion level with its rim, so the animal sits ON the back and not in a hole)
  const sz = (query('seatz', which) ?? s.seatZ) * s.width; const down = (x: number, z: number): number | null => { ray.set(new THREE.Vector3(x, box.max.y + 1, z), new THREE.Vector3(0, -1, 0)); return ray.intersectObjects(meshes, false)[0]?.point.y ?? null; };
  const hw = s.cushion * s.width; const rimY = Math.max(...[[hw, sz], [-hw, sz], [0, sz - hw]].map(([x, z]) => down(x, z) ?? 0)) || size.y * 0.8;
  const cushion = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 7), std('#f6bcc9', 0.45)); cushion.name = 'batiCushion'; cushion.scale.set(hw * 1.08, 0.1, hw * 1.08); cushion.position.set(0, rimY - 0.085, sz); carrier.add(cushion);
  const seatNode = new THREE.Object3D(); seatNode.name = 'riderSeat'; seatNode.position.set(0, rimY - (query('sink', which) ?? s.sink), sz); carrier.add(seatNode);
  let t = 0; const bati = {
    root, real: kind === 'glb', error: null,
    tick: (dt: number) => { t += dt; ring.rotation.y -= dt * s.spin; tilt.rotation.z = Math.sin(t * 0.9) * 0.03; carrier.position.y = s.hover + Math.sin(t * 1.5) * 0.03; carrier.scale.set(1 + Math.sin(t * 1.3) * 0.006, 1 - Math.sin(t * 1.6) * 0.008, 1 + Math.sin(t * 1.3) * 0.006); },
    dispose: () => { tex.dispose(); root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose(); }); },
  };
  return { bati, form: uranusForm(which), root, seatNode, box, width: size.x, length: size.z, bodyMeshes: meshes, unit: 1, kind, ring, /** false = show the painted eyes (glasses off) */ setEyesHidden: (on: boolean) => { off.uEyes.value = on ? 1 : 0; } };
}
