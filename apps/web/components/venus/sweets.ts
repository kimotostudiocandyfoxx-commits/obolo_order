import * as THREE from 'three';
import { DONUT, OSHI_HALLS, OSHI_SWEETS, SWEETS_OUT, VENUS_GENRES, type Hall } from '@/lib/venus/config';
import { groundHeight } from '@/lib/venus/bowl';
import { loadVenusGlb, tintedSet, type GlbKind, type TintedSet } from './glb';

/**
 * The 8 推しホール as SWEETS halls (VENUS-DESIGN-V2 section 31): each = a donut ring (donut.glb, the hole is the bowl you lie in, the stair gap faces My Hall) + its own small sweets building beside it (4 Tripo bases x2, the second of each retinted).
 * Budget: only the K nearest halls draw the real models (about 3k tris each; K from the quality tier), the others are a cheap proxy (a torus and a cone, about 250 tris) that the fog hides; the swap is by distance to the camera each frame.
 */
export const NEAR_HALLS = { high: 2, mid: 1, low: 0 } as const;
const BASES: readonly ('shop' | 'puff' | 'macaron' | 'crepe')[] = ['shop', 'puff', 'macaron', 'crepe'];
export type Sweets = { group: THREE.Group; update(camera: THREE.Camera): void; tris(): number; dispose(): void };

const hallPose = (h: Hall) => { const yaw = Math.atan2(-h.cx, -h.cz); const out = Math.hypot(h.cx, h.cz); const ux = h.cx / out, uz = h.cz / out; return { yaw, bx: h.cx + ux * SWEETS_OUT, bz: h.cz + uz * SWEETS_OUT }; };

export async function buildSweets(near: number): Promise<Sweets> {
  const kinds: GlbKind[] = ['donut', ...BASES, 'donutLo', ...BASES.map((b) => (b + 'Lo') as GlbKind)]; const glbAll = await Promise.all(kinds.map((k) => loadVenusGlb(k))); const glb = glbAll.slice(0, 5); const glbLo = glbAll.slice(5);
  const group = new THREE.Group(); group.name = 'sweets';
  const donut = tintedSet(glb[0], 8, 'donutHalls'); group.add(donut.mesh);
  const bld: Record<string, TintedSet> = {}; BASES.forEach((b, i) => { bld[b] = tintedSet(glb[i + 1], 2, 'sweets-' + b); group.add(bld[b].mesh); });
  // far LOD: the same models simplified to about 1k tris (meshopt), so all 8 halls are really there and visible from the start view
  const donutLo = tintedSet(glbLo[0], 8, 'donutHallsLo'); group.add(donutLo.mesh); const bldLo: Record<string, TintedSet> = {}; BASES.forEach((b, i) => { bldLo[b] = tintedSet(glbLo[i + 1], 8, 'sweetsLo-' + b); group.add(bldLo[b].mesh); });
  // far proxies (now unused, kept empty): a torus (the donut) and a cone on a drum (the building), tinted by the genre colour
  const torus = new THREE.TorusGeometry(DONUT.outerR * 0.66, DONUT.outerR * 0.27, 6, 12); torus.rotateX(Math.PI / 2); torus.scale(1, 0.55, 1); torus.translate(0, 1.6, 0);
  const proxyD = new THREE.InstancedMesh(torus, new THREE.MeshLambertMaterial({ color: '#e7b27a' }), 8); proxyD.name = 'donutProxy'; proxyD.frustumCulled = false; proxyD.count = 0;
  const drum = new THREE.CylinderGeometry(2.4, 2.8, 3.4, 8); drum.translate(0, 1.7, 0); const roof = new THREE.ConeGeometry(3.2, 3.2, 8); roof.translate(0, 5.0, 0);
  const bGeo = new THREE.BufferGeometry(); { const a = drum.toNonIndexed(), b = roof.toNonIndexed(); const pos = new Float32Array(a.attributes.position.count * 3 + b.attributes.position.count * 3); pos.set(a.attributes.position.array as Float32Array, 0); pos.set(b.attributes.position.array as Float32Array, a.attributes.position.count * 3); bGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bGeo.computeVertexNormals(); }
  const proxyB = new THREE.InstancedMesh(bGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), 8); proxyB.name = 'sweetsProxy'; proxyB.frustumCulled = false; proxyB.count = 0; group.add(proxyD, proxyB);
  const tintOf = (h: Hall) => OSHI_SWEETS[h.genre!].tint; const hexOf = (h: Hall) => VENUS_GENRES.find((g) => g.id === h.genre)!.hex;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color();
  const groundY = (h: Hall) => groundHeight(h.cx, h.cz);
  const nearCount = () => ({ d: donut.mesh.count, b: Object.values(bld).reduce((n, x) => n + x.mesh.count, 0), p: proxyD.count });
  const update = (camera: THREE.Camera): void => {
    const sorted = [...OSHI_HALLS].sort((a, b) => Math.hypot(a.cx - camera.position.x, a.cz - camera.position.z) - Math.hypot(b.cx - camera.position.x, b.cz - camera.position.z));
    const nearH = sorted.slice(0, near), farH = sorted.slice(near);
    donut.fill(nearH.map((h) => ({ x: h.cx, y: groundY(h) - DONUT.sink, z: h.cz, yaw: hallPose(h).yaw, tint: hexOf(h) })));
    for (const b of BASES) bld[b].fill(nearH.filter((h) => OSHI_SWEETS[h.genre!].base === b).map((h) => { const pz = hallPose(h); return { x: pz.bx, y: groundHeight(pz.bx, pz.bz), z: pz.bz, yaw: pz.yaw, tint: tintOf(h), scale: 2.4 }; }));
    donutLo.fill(farH.map((h) => ({ x: h.cx, y: groundY(h) - DONUT.sink, z: h.cz, yaw: hallPose(h).yaw, tint: hexOf(h) })));
    for (const b of BASES) bldLo[b].fill(farH.filter((h) => OSHI_SWEETS[h.genre!].base === b).map((h) => { const pz = hallPose(h); return { x: pz.bx, y: groundHeight(pz.bx, pz.bz), z: pz.bz, yaw: pz.yaw, tint: tintOf(h), scale: 2.4 }; }));
    void C; void E; void M; void Q; void P; void S; void hexOf;
  };
  return { group, update, tris() { const c = nearCount(); return Math.round(donutLo.mesh.count * glbLo[0].tris + Object.entries(bldLo).reduce((n, [k, v]) => n + v.mesh.count * glbLo[BASES.indexOf(k as never) + 1].tris, 0) + c.d * glb[0].tris + Object.entries(bld).reduce((n, [k, v]) => n + v.mesh.count * glb[BASES.indexOf(k as never) + 1].tris, 0) + c.p * 260); }, dispose() { donutLo.dispose(); Object.values(bldLo).forEach((x) => x.dispose()); donut.dispose(); Object.values(bld).forEach((x) => x.dispose()); torus.dispose(); bGeo.dispose(); (proxyD.material as THREE.Material).dispose(); (proxyB.material as THREE.Material).dispose(); } };
}
