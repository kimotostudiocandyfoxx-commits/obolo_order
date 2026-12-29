// Mercury jelly Bati (owner 2026-12-29): instead of the many short leg-like tentacles hanging below, TWO long soft arms grow from the underside and hang at the SIDES of the face.
// The GLB is not edited (it is meshopt + webp + quantised; the planet-mini scene also fits the face decal to it): at build time (once, in createBati('mercury')) the triangles that lie entirely below a cut height are
// dropped from a CLONED geometry (the tentacles), the open underside is closed by a rounded cap, and two tapered tube arms (rounded tips, a gentle S-curve, jelly colours, vertex-coloured, no transparency) are added as children
// of the mount's animated carrier group, so they bob / squash with the bell. The arms sway procedurally from the mount's tick (`update`), 16 rings x 8 = 272 vertices each rewritten per frame (a few microseconds).
// Reproducible and iOS-safe: plain MeshLambert with vertex colours. `?arms=1` enables it (off by default since rev 7: the owner wants the original tentacles, swaying).
import * as THREE from 'three';

export type JellyArmsTune = { cut: number; baseX: number; baseZ: number; len: number; radius: number; spread: number; reach: number; sway: number; /** start height above the cut, fraction of the body height */ top: number; /** the six SHORT arms: length (of the body height), radius (of the width), and the spread of their bases (1 = as designed) */ shortLen: number; shortRadius: number; shortRing: number };
export const JELLY_ARMS: JellyArmsTune = { cut: 0.2, baseX: 0.4, baseZ: 0.2, len: 0.7, radius: 0.068, spread: 0.22, reach: 0.5, sway: 1, top: 0.14, shortLen: 0.34, shortRadius: 0.05, shortRing: 1 };
/** lab override: ?ja=cut,baseX,baseZ,len,radius,spread,reach,sway,top */
const queryArms = (): Partial<JellyArmsTune> => { const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('ja'); if (!q) return {}; const [cut, baseX, baseZ, len, radius, spread, reach, sway, top, shortLen, shortRadius, shortRing] = q.split(',').map((x) => (x === '' ? undefined : Number(x))); const o: Partial<JellyArmsTune> = {}; if (cut !== undefined) o.cut = cut; if (baseX !== undefined) o.baseX = baseX; if (baseZ !== undefined) o.baseZ = baseZ; if (len !== undefined) o.len = len; if (radius !== undefined) o.radius = radius; if (spread !== undefined) o.spread = spread; if (reach !== undefined) o.reach = reach; if (sway !== undefined) o.sway = sway; if (top !== undefined) o.top = top; if (shortLen !== undefined) o.shortLen = shortLen; if (shortRadius !== undefined) o.shortRadius = shortRadius; if (shortRing !== undefined) o.shortRing = shortRing; return o; };
/** the long-arm variant is OFF by default since the owner found long arms creepy (rev 7): `?arms=1` turns it on (kept for reference) */
export const armsOn = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('arms') === '1';
const OWN = (n: string) => n === 'batiArms' || n === 'batiCap' || n === 'batiGlasses' || n === 'riderBowl';
const underOwn = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (OWN(p.name)) return true; return false; };
const RINGS = 16, SIDES = 8;
const colA = new THREE.Color('#ecdcee'), colB = new THREE.Color('#b8e3ee');

export type JellyArms = { cap: THREE.Mesh; arms: THREE.Mesh; update(dt: number): void; stats(): { speed01: number; lag: number }; removedTriangles: number; keptTriangles: number };
export function reshapeJelly(root: THREE.Object3D, tune: Partial<JellyArmsTune> = {}): JellyArms | null {
  const T = { ...JELLY_ARMS, ...queryArms(), ...tune }; root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = []; root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !underOwn(m) && !(m.geometry as THREE.BufferGeometry).type.includes('Plane') && (m.material as THREE.Material).side !== THREE.BackSide && m.visible) meshes.push(m); });
  if (!meshes.length) return null;
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(); const box = new THREE.Box3(); for (const m of meshes) box.union(new THREE.Box3().setFromObject(m)); box.applyMatrix4(inv);
  const W = box.max.x - box.min.x, L = box.max.z - box.min.z, H = box.max.y - box.min.y, yCut = box.min.y + T.cut * H;
  root.userData.jellyBox = box.clone(); // the ORIGINAL body box (with the tentacles): the glasses fit is expressed against it
  let removed = 0, kept = 0; let rx = 0, rz = 0, cxs = 0, czs = 0, nb = 0; const v = new THREE.Vector3();
  let big: THREE.Mesh = meshes[0], bs = 0; for (const m of meshes) { const s = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); const vv = s.x * s.y * s.z; if (vv > bs) { bs = vv; big = m; } }
  for (const m of meshes) {
    const g = m.geometry.clone(); const pos = g.attributes.position; const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld); const ys = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mat); ys[i] = v.y; if (v.y >= yCut && v.y < yCut + 0.07 * H) { rx = Math.max(rx, Math.abs(v.x)); rz = Math.max(rz, Math.abs(v.z)); cxs += v.x; czs += v.z; nb++; } }
    const idx = g.index; const n = idx ? idx.count : pos.count; const out: number[] = [];
    for (let i = 0; i < n; i += 3) { const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2; if (ys[a] < yCut && ys[b] < yCut && ys[c] < yCut) removed++; else { out.push(a, b, c); kept++; } }
    g.setIndex(out); m.geometry = g;
  }
  const carrier = (big.parent ?? root) as THREE.Object3D; carrier.updateMatrixWorld(true);
  const toC = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(carrier.matrixWorld).invert(), root.matrixWorld); const cs = carrier.getWorldScale(new THREE.Vector3()).x / root.getWorldScale(new THREE.Vector3()).x; // root units -> carrier units
  const col = (g: THREE.BufferGeometry, c: THREE.Color) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  // cap: a flattened lower hemisphere closing the underside at the cut
  const cx = nb ? cxs / nb : 0, cz = nb ? czs / nb : 0; const capG = col(new THREE.SphereGeometry(1, 24, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.Color('#e9dcef')); capG.scale(rx * 0.9, 0.07 * H, rz * 0.9);
  capG.translate(cx, yCut + 0.02 * H, cz); capG.applyMatrix4(toC); const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const cap = new THREE.Mesh(capG, mat); cap.name = 'batiCap'; cap.frustumCulled = false; carrier.add(cap);
  // limbs: 2 LONG arms at the sides of the face + 6 SHORT arms of the same kind around the underside (owner: ~8 limbs). A limb = a tapered tube along a Catmull-Rom spine (rings x sides), rounded tip, vertex colours.
  type Limb = { sd: number; long: boolean; bx: number; bz: number; rings: number; sides: number; ph: number; off: number };
  const SHORT: [number, number][] = [[0.3, 0.42], [0.4, -0.04], [0.28, -0.46]]; // short-arm bases (fractions of W / L), mirrored left / right
  const limbs: Limb[] = []; for (let s = 0; s < 2; s++) limbs.push({ sd: s === 0 ? 1 : -1, long: true, bx: T.baseX, bz: T.baseZ, rings: RINGS, sides: SIDES, ph: s * 1.7, off: 0 });
  SHORT.forEach(([bx, bz], j) => { for (let s = 0; s < 2; s++) limbs.push({ sd: s === 0 ? 1 : -1, long: false, bx: bx * T.shortRing, bz, rings: 8, sides: 6, ph: 0.9 + j * 1.3 + s * 2.1, off: 0 }); });
  let total = 0; for (const l of limbs) { l.off = total; total += (l.rings + 1) * l.sides; }
  const geo = new THREE.BufferGeometry(); const P = new Float32Array(total * 3), N = new Float32Array(total * 3), C = new Float32Array(total * 3); const index: number[] = [];
  for (const l of limbs) { for (let i = 0; i < l.rings; i++) for (let k = 0; k < l.sides; k++) { const a0 = l.off + i * l.sides + k, b0 = l.off + i * l.sides + ((k + 1) % l.sides), c0 = l.off + (i + 1) * l.sides + k, d0 = l.off + (i + 1) * l.sides + ((k + 1) % l.sides); index.push(a0, c0, b0, b0, c0, d0); }
    for (let i = 0; i <= l.rings; i++) { const u = i / l.rings; const c = colA.clone().lerp(colB, Math.pow(u, 1.2)); for (let k = 0; k < l.sides; k++) { const o = (l.off + i * l.sides + k) * 3; C[o] = c.r; C[o + 1] = c.g; C[o + 2] = c.b; } } }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(index);
  const arms = new THREE.Mesh(geo, mat); arms.name = 'batiArms'; arms.frustumCulled = false; carrier.add(arms);
  const spine = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]); const spine4 = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
  const tmp = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3(), up2 = new THREE.Vector3(), ref = new THREE.Vector3(), rad = new THREE.Vector3(), ctr = new THREE.Vector3();
  // motion: slow organic sway (periods 4 s and 2 s: the 4 s flight loop closes seamlessly, per-limb phases), amplitude up with the mount's speed, and a lagged drag (follow-through) against the mount's world velocity
  const W1 = Math.PI / 2, W2 = Math.PI; let spd = 1; const lagV = new THREE.Vector3(), wpos = new THREE.Vector3(), wprev = new THREE.Vector3(), vel = new THREE.Vector3(), q = new THREE.Quaternion(); let first = true; let sp = 0;
  let t = 0; const drop = T.len * H, dropS = T.shortLen * H;
  const build = () => {
    for (const l of limbs) { const sd = l.sd, ph = l.ph, sw = T.sway; const sp = l.long ? spine : spine4; const pts = sp.points;
      const base = l.long ? [[l.bx, 0.0, l.bz], [l.bx + 0.05, -0.2, l.bz + 0.05], [l.bx + 0.04 + T.spread, -0.45, l.bz + 0.03], [l.bx + 0.1 + T.spread, -0.72, l.bz + 0.1], [l.bx + 0.07 + T.spread, -1.0, l.bz + 0.14]]
        : [[l.bx, 0.0, l.bz], [l.bx + 0.03, -0.35, l.bz + 0.02], [l.bx + 0.08, -0.7, l.bz + 0.05], [l.bx + 0.12, -1.0, l.bz + 0.07]];
      const m = base.length - 1; const top = l.long ? T.top : 0.02; const dr = l.long ? drop : dropS; const amp = l.long ? 1 : 1.4;
      base.forEach((b, i) => { const k = i / m; const wx = Math.sin(t * W1 + ph + k * 2.1) * 0.035 * k * sw * amp * spd * W, wz = Math.sin(t * W1 + ph * 1.3 + k * 1.7) * 0.04 * k * sw * amp * spd * L; pts[i].set(sd * b[0] * W + wx * sd, yCut + top * H + b[1] * dr + Math.sin(t * W2 + ph + k) * 0.01 * H * k * spd + (l.long ? T.reach * k * k * dr * 0.6 : 0), b[2] * L + wz).addScaledVector(lagV, k * k * (l.long ? 1 : 0.6)).applyMatrix4(toC); });
      const r0 = (l.long ? T.radius : T.shortRadius) * W / cs;
      for (let i = 0; i <= l.rings; i++) { const u = i / l.rings; sp.getPoint(u, ctr); sp.getTangent(u, tan); ref.set(0, 0, 1); if (Math.abs(tan.dot(ref)) > 0.9) ref.set(1, 0, 0); side.crossVectors(tan, ref).normalize(); up2.crossVectors(side, tan).normalize();
        const r = r0 * (1 - 0.6 * u) * Math.sqrt(Math.max(0, 1 - Math.pow(u, 7)));
        for (let k = 0; k < l.sides; k++) { const th = (k / l.sides) * Math.PI * 2; rad.copy(side).multiplyScalar(Math.cos(th)).addScaledVector(up2, Math.sin(th)); tmp.copy(ctr).addScaledVector(rad, r); const o = (l.off + i * l.sides + k) * 3; P[o] = tmp.x; P[o + 1] = tmp.y; P[o + 2] = tmp.z; N[o] = rad.x; N[o + 1] = rad.y; N[o + 2] = rad.z; } } }
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true; (geo.attributes.normal as THREE.BufferAttribute).needsUpdate = true;
  };
  build();
  return { cap, arms, removedTriangles: removed, keptTriangles: kept, update(dt) { dt = Math.min(0.05, Math.max(1e-4, dt)); t += dt; carrier.getWorldPosition(wpos); if (first) { wprev.copy(wpos); first = false; } vel.copy(wpos).sub(wprev).divideScalar(dt); wprev.copy(wpos); root.getWorldQuaternion(q).invert(); vel.applyQuaternion(q).divideScalar(root.getWorldScale(tmp).x || 1); const sp0 = Math.min(1, vel.length() / 0.6); sp += (sp0 - sp) * (1 - Math.exp(-dt * 3)); spd = 1 + 0.8 * sp; const k = 1 - Math.exp(-dt * 5); lagV.x += (-vel.x * 0.12 - lagV.x) * k; lagV.y += (-vel.y * 0.12 - lagV.y) * k; lagV.z += (-vel.z * 0.12 - lagV.z) * k; lagV.clampLength(0, 0.12 * H); build(); }, stats: () => ({ speed01: sp, lag: lagV.length() }) };
}
