// CPU clip check of a rider against its mount: skins the rider's vertices in the current pose (SkinnedMesh.applyBoneTransform), then counts the vertices that lie INSIDE the mount's body meshes
// (ray parity along +y against the body triangles) and by how deep they are, split by body part (the dominant bone of the vertex). Used by the QA harness; not shipped in the lab UI.
import * as THREE from 'three';
import type { Mount, Rider } from './rider';

export type ClipReport = { verts: number; inside: number; insidePct: number; maxDepth: number; byPart: Record<string, { n: number; max: number }>; worst: [number, number, number][] };
const PART = (name: string) => (/^(foot)/.test(name) ? 'boot' : /^lowerLeg/.test(name) ? 'shank' : /^upperLeg/.test(name) ? 'thigh' : /^hem/.test(name) ? 'hem' : /^(hips|spine)/.test(name) ? 'body' : /^tail/.test(name) ? 'tail' : /^(hand|foreArm|upperArm)/.test(name) ? 'arm' : 'upper');
/** point-inside-the-mount-body test (ray parity along +y against the body triangles, mount-root frame) */
export function makeInside(mount: Mount): (p: THREE.Vector3) => boolean {
  mount.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(mount.root.matrixWorld).invert(); const tris: number[] = []; const v = new THREE.Vector3();
  for (const m of mount.bodyMeshes) { const g = m.geometry as THREE.BufferGeometry; const pa = g.attributes.position; const idx = g.index; const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld); const n = idx ? idx.count : pa.count; for (let i = 0; i < n; i++) { const k = idx ? idx.getX(i) : i; v.fromBufferAttribute(pa, k).applyMatrix4(mat); tris.push(v.x, v.y, v.z); } }
  const T = tris.length / 9;
  return (p) => { let hits = 0; for (let t = 0; t < T; t++) { const o = t * 9; const ax = tris[o] - p.x, az = tris[o + 2] - p.z, bx = tris[o + 3] - p.x, bz = tris[o + 5] - p.z, cx = tris[o + 6] - p.x, cz = tris[o + 8] - p.z; const d1 = ax * bz - az * bx, d2 = bx * cz - bz * cx, d3 = cx * az - cz * ax; if ((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) continue; const s = d1 + d2 + d3; if (s === 0) continue; const y = (tris[o + 1] * d2 + tris[o + 4] * d3 + tris[o + 7] * d1) / s; if (y > p.y) hits++; } return hits % 2 === 1; };
}
/** Mercury: does the bowl (walls / floor, below the lip) stay INSIDE the jelly body? Counts the bowl vertices below the lip that are outside the body (the "bulge under the jelly" of rev 3) and how far below the body's lowest underside point the bowl reaches. */
export function bowlEscape(mount: Mount): { verts: number; outside: number; outsidePct: number; lipVerts: number; lipOutside: number } {
  const bowl = mount.bowl!; bowl.updateMatrixWorld(true); const inside = makeInside(mount); const inv = new THREE.Matrix4().copy(mount.root.matrixWorld).invert(); const m = new THREE.Matrix4().multiplyMatrices(inv, bowl.matrixWorld);
  const pos = bowl.geometry.attributes.position; const p = new THREE.Vector3(); let verts = 0, outside = 0, lipVerts = 0, lipOutside = 0;
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); const lip = p.y > -0.01; if (lip) lipVerts++; else verts++; p.applyMatrix4(m); if (!inside(p)) { if (lip) lipOutside++; else outside++; } }
  return { verts, outside, outsidePct: verts ? (100 * outside) / verts : 0, lipVerts, lipOutside };
}
/** Mercury: the rider's lower body is INSIDE the bowl on purpose, so the test is "does anything poke through the bowl wall / bottom": skinned vertices below the rim that are outside the inner wall (radius profile of buildBowl, minus a 4 % margin) or below the bowl floor */
function bowlClip(rider: Rider, mount: Mount): ClipReport {
  const bowl = mount.bowl!; rider.group.updateMatrixWorld(true); bowl.updateMatrixWorld(true);
  let sm: THREE.SkinnedMesh | null = null; rider.animal.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) sm = o as THREE.SkinnedMesh; });
  const mesh = sm as unknown as THREE.SkinnedMesh; mesh.skeleton.update();
  const g = bowl.geometry.boundingBox ?? (bowl.geometry.computeBoundingBox(), bowl.geometry.boundingBox!); const D = -g.min.y, R = g.max.x / 1.0; // origin = rim centre, y down; R = rim tube included: use the inner wall = 0.955 * 0.94.. profile
  const prof: [number, number][] = [[0, 1], [0.2, 0.94], [0.5, 0.8], [0.8, 0.55], [0.96, 0.2], [1, 0]]; const wall = (d: number) => { for (let i = 0; i < prof.length - 1; i++) { const a = prof[i], b = prof[i + 1]; if (d >= a[0] && d <= b[0]) return (a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0])) * 0.95; } return 0; };
  const Rr = R; /* the torus adds 0.985R + 1.25*0.075R ~ 1.0786R: the lathe radius is the rim radius R */
  const toBowl = new THREE.Matrix4().copy(bowl.matrixWorld).invert().multiply(mesh.matrixWorld); const pos = mesh.geometry.attributes.position; const sk = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight; const bones = mesh.skeleton.bones;
  const byPart: ClipReport['byPart'] = {}; const p = new THREE.Vector3(); let inside = 0, maxDepth = 0; const worst: [number, number, number][] = []; let below = 0; const inJelly = makeInside(mount); const toRoot = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(mount.root.matrixWorld).invert(), mesh.matrixWorld); const q = new THREE.Vector3(); let hidden = 0;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, p); p.applyMatrix4(toBowl); if (p.y >= 0) continue; below++;
    const d = -p.y / D; const r = Math.hypot(p.x, p.z); const lim = d > 1 ? 0 : wall(d) * Rr * 0.96; const ex = d > 1 ? (d - 1) * D + 0.001 : r - lim; if (ex <= 0) continue; { /* a vertex past the bowl wall is only a VISIBLE poke when it is also outside the jelly body (inside the jelly it is hidden by the jelly surface) */ q.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, q); q.applyMatrix4(toRoot); if (inJelly(q)) { hidden++; continue; } }
    let best = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = sk.getComponent(i, k); } }
    const part = PART(bones[best]?.name ?? 'x'); inside++; maxDepth = Math.max(maxDepth, ex); const e = (byPart[part] ??= { n: 0, max: 0 }); e.n++; e.max = Math.max(e.max, ex); if (worst.length < 12 && ex > 0.02) worst.push([p.x, p.y, p.z]);
  }
  return { verts: below, inside, insidePct: below ? (100 * inside) / below : 0, maxDepth, byPart: { ...byPart, hiddenInJelly: { n: hidden, max: 0 } }, worst };
}
export function clipReport(rider: Rider, mount: Mount): ClipReport {
  if (mount.bowl) return bowlClip(rider, mount);
  rider.group.updateMatrixWorld(true); mount.root.updateMatrixWorld(true);
  let sm: THREE.SkinnedMesh | null = null; rider.animal.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) sm = o as THREE.SkinnedMesh; });
  const mesh = sm as unknown as THREE.SkinnedMesh; mesh.skeleton.update();
  // body triangles in the mount-root frame
  const inv = new THREE.Matrix4().copy(mount.root.matrixWorld).invert(); const tris: number[] = []; const v = new THREE.Vector3();
  for (const m of mount.bodyMeshes) { const g = m.geometry as THREE.BufferGeometry; const p = g.attributes.position; const idx = g.index; const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld); const n = idx ? idx.count : p.count; for (let i = 0; i < n; i++) { const k = idx ? idx.getX(i) : i; v.fromBufferAttribute(p, k).applyMatrix4(mat); tris.push(v.x, v.y, v.z); } }
  const toMount = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld); const pos = mesh.geometry.attributes.position; const sk = mesh.geometry.attributes.skinIndex; const sw = mesh.geometry.attributes.skinWeight; const bones = mesh.skeleton.bones;
  const byPart: ClipReport['byPart'] = {}; let inside = 0, maxDepth = 0; const worst: [number, number, number][] = []; const p = new THREE.Vector3();
  const T = tris.length / 9; const ox = new Float32Array(1);
  // spatial prefilter: body bbox
  const bb = mount.box; void ox;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, p); p.applyMatrix4(toMount);
    if (p.x < bb.min.x || p.x > bb.max.x || p.y < bb.min.y || p.y > bb.max.y || p.z < bb.min.z || p.z > bb.max.z) continue;
    // ray +y parity: count the triangles above the point whose xz-projection contains it; depth = distance to the nearest hit above
    let hits = 0, nearest = Infinity;
    for (let t = 0; t < T; t++) { const o = t * 9; const ax = tris[o] - p.x, az = tris[o + 2] - p.z, bx = tris[o + 3] - p.x, bz = tris[o + 5] - p.z, cx = tris[o + 6] - p.x, cz = tris[o + 8] - p.z;
      const d1 = ax * bz - az * bx, d2 = bx * cz - bz * cx, d3 = cx * az - cz * ax; if ((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) continue; const s = d1 + d2 + d3; if (s === 0) continue;
      const y = (tris[o + 1] * d2 + tris[o + 4] * d3 + tris[o + 7] * d1) / s; if (y > p.y) { hits++; if (y - p.y < nearest) nearest = y - p.y; } }
    if (hits % 2 === 1) {
      // depth below the surface; use the min of up-distance (cheap proxy)
      let best = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = sk.getComponent(i, k); } }
      const part = PART(bones[best]?.name ?? 'x'); const d = nearest; inside++; maxDepth = Math.max(maxDepth, d); const e = (byPart[part] ??= { n: 0, max: 0 }); e.n++; e.max = Math.max(e.max, d); if (worst.length < 12 && d > 0.02) worst.push([p.x, p.y, p.z]);
    }
  }
  return { verts: pos.count, inside, insidePct: (100 * inside) / pos.count, maxDepth, byPart, worst };
}

/** hem flips: robe-skirt triangles (dominant bone = a hem bone) whose skinned face normal points against the bind-pose one (dot < 0): the "dark trousers show through" artefact of the run clip (ANIMAL-RIG.md known issues). */
export function flipReport(rider: { animal: { root: THREE.Object3D } }): { hemTris: number; flipped: number; pct: number; allFlipped: number; tris: number } {
  let sm: THREE.SkinnedMesh | null = null; rider.animal.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) sm = o as THREE.SkinnedMesh; });
  const mesh = sm as unknown as THREE.SkinnedMesh; mesh.skeleton.update(); const g = mesh.geometry; const pos = g.attributes.position; const idx = g.index!; /* the hem triangle set is fixed by the PUBLISHED skin, also when the rider wears the seated skin (seatedSkin.ts), so the numbers stay comparable */ const gs = (g.userData.seatSource as THREE.BufferGeometry | undefined) ?? g; const sk = gs.attributes.skinIndex, sw = gs.attributes.skinWeight; const bones = mesh.skeleton.bones;
  const P: THREE.Vector3[] = [], R: THREE.Vector3[] = []; for (let i = 0; i < pos.count; i++) { R.push(new THREE.Vector3().fromBufferAttribute(pos, i)); const v = R[i].clone(); mesh.applyBoneTransform(i, v); P.push(v); }
  const isHem = (i: number) => { let w = 0; for (let k = 0; k < 4; k++) if (/^hem/.test(bones[sk.getComponent(i, k)]?.name ?? '')) w += sw.getComponent(i, k); return w > 0.5; };
  const hem = new Uint8Array(pos.count); for (let i = 0; i < pos.count; i++) hem[i] = isHem(i) ? 1 : 0;
  const n0 = new THREE.Vector3(), n1 = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(); let hemTris = 0, flipped = 0, allFlipped = 0; const T = idx.count / 3;
  for (let t = 0; t < T; t++) { const i0 = idx.getX(t * 3), i1 = idx.getX(t * 3 + 1), i2 = idx.getX(t * 3 + 2);
    n0.crossVectors(a.subVectors(R[i1], R[i0]), b.subVectors(R[i2], R[i0])); n1.crossVectors(a.subVectors(P[i1], P[i0]), b.subVectors(P[i2], P[i0])); const f = n0.dot(n1) < 0 && n0.lengthSq() > 1e-10 && n1.lengthSq() > 1e-10; if (f) allFlipped++;
    if (hem[i0] + hem[i1] + hem[i2] >= 2) { hemTris++; if (f) flipped++; } }
  return { hemTris, flipped, pct: hemTris ? (100 * flipped) / hemTris : 0, allFlipped, tris: T };
}

/** Mercury arms: the smallest distance (mount-root units) from the two arm tubes to the rider's skinned vertices and to the glasses, and how far the arms stay from the bowl. Arms are children of the carrier: world positions are used. */
export function armsClearance(rider: Rider | null, mount: Mount): { armsToRider: number | null; armsToGlasses: number | null; armsToBowl: number | null; armVerts: number } | null {
  const arms = mount.root.getObjectByName('batiArms') as THREE.Mesh | null; if (!arms) return null; mount.root.updateMatrixWorld(true);
  const ap = arms.geometry.attributes.position; const A: THREE.Vector3[] = []; for (let i = 0; i < ap.count; i += 2) A.push(new THREE.Vector3().fromBufferAttribute(ap, i).applyMatrix4(arms.matrixWorld));
  const minTo = (pts: THREE.Vector3[]) => { let best = 1e9; for (const p of pts) for (const a of A) { const d = p.distanceToSquared(a); if (d < best) best = d; } return Math.sqrt(best); };
  const sc = mount.root.getWorldScale(new THREE.Vector3()).x || 1; let toRider: number | null = null;
  if (rider) { let sm: THREE.SkinnedMesh | null = null; rider.animal.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) sm = o as THREE.SkinnedMesh; }); const mesh = sm as unknown as THREE.SkinnedMesh; mesh.skeleton.update(); const P: THREE.Vector3[] = []; const pos = mesh.geometry.attributes.position; for (let i = 0; i < pos.count; i += 4) { const p = new THREE.Vector3().fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, p); P.push(p.applyMatrix4(mesh.matrixWorld)); } toRider = minTo(P) / sc; }
  const g = mount.root.getObjectByName('batiGlasses'); let toGl: number | null = null; if (g) { const P: THREE.Vector3[] = []; g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const pa = m.geometry.attributes.position; for (let i = 0; i < pa.count; i += 5) P.push(new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld)); } }); toGl = P.length ? minTo(P) / sc : null; }
  let toBowl: number | null = null; if (mount.bowl) { const bp = mount.bowl.geometry.attributes.position; const P: THREE.Vector3[] = []; for (let i = 0; i < bp.count; i += 4) P.push(new THREE.Vector3().fromBufferAttribute(bp, i).applyMatrix4(mount.bowl.matrixWorld)); toBowl = minTo(P) / sc; }
  return { armsToRider: toRider, armsToGlasses: toGl, armsToBowl: toBowl, armVerts: A.length };
}
