// A profile animal (27-bone rig) riding a mount: Bati on Jupiter (bati-jupiter-v5), the jelly on Mercury (mercury-slime). RIDER.md.
// The rider group is a real child of the mount's root (`rig.attach`-style parenting: the mount's flight carries it); each frame the group's pose is copied from a SEAT node that lives inside the mount's
// animated body (so the bob / breathing squash of the mount moves the seat, but the rider itself is never squashed). The pose comes from ridePose.ts, written straight to the bones (no gait).
import { installClipBelow, mountRearZ, mountUnderside } from '@/lib/animal3d/clipBelow';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { LookId } from '@/lib/profile/looksOverlay';
import { DEFAULT_ROBE, type RobeId } from '@/lib/profile/robePattern';
import { loadAnimal3d, type Animal3d } from '@/lib/animal3d/loadAnimal';
import { createBati, type BatiCompanion, type BatiForm } from '@/components/moon3d/avatar';
import { BONE_NAMES, type BoneName } from '@/lib/animal3d-rig/skeleton';
import { makeTwoSided, useSeatedSkin, type SeatSkinOpts } from './seatedSkin';
import { Lag, RIDE_DEFAULT, RIDE_SIDE, BOWL_TUNE, TRIKE_TUNE, legIK, ridePose, type RideTune } from './ridePose';

export type RideForm = Extract<BatiForm, 'jupiter' | 'mercury'> | 'trike' | 'venuscloud' | 'penguin' | 'whale' | 'uranustop' | 'uranussaucer' | 'popcart';
/** the forms made by createMount (a Bati): the trike (Saturn) is built by trikeMount.createTrikeMount from the assembled Saturn trike */
export type BatiRideForm = Exclude<RideForm, 'trike' | 'venuscloud' | 'penguin' | 'whale' | 'uranustop' | 'uranussaucer' | 'popcart'>;
/** per mount: where the seat sits on the body's bounding box (fractions of the body box, z from the back end), the rider's height relative to the body width, the pose tune */
export type MountTune = { /** hide everything of the animal below the mount's underside (default on); clipPct = the percentile of the underside heights used as the level (default 0.85) */ clipBelow?: boolean; clipPct?: number; /** hide the rider behind the mount's rear edge (+ this many figure heights; the tail poking through the rear panel of the trike) */ clipBehind?: number; /** seated skin for the skirt (seatedSkin.ts, default on): false = the published weights (measurement of the old look) */ seatedSkin?: boolean; /** two-sided cloth for the rider (default on, rev 11): a triangle that folds over / an opening of the robe shell shows the cloth from inside instead of being culled into a see-through hole (RIDER.md 5h) */ doubleSide?: boolean; /** overrides of SEAT_SKIN (QA) */ seatOpts?: Partial<SeatSkinOpts>; /** scale of the mount (Bati) relative to the rider, whose size is fixed: 1 = as built */ mountScale: number; /** Mercury: a real cavity (bowl + rim) the rider's lower body sits in: rim radius / depth as fractions of the body width */ bowl?: { r: number; depth: number; dy: number }; /** where the reins hook onto the mount: x (fraction of the body width) and z (of the length) in the rider-group frame */ reinX: number; reinZ: number; /** seat height above the back surface, in figure heights (the pelvis joint) */ lift: number; seatZ: number; seatDy: number; seatDx?: number; height: number; faceYaw: number; tune: Partial<RideTune> };
export const MOUNT_TUNE: Record<RideForm, MountTune> = {
  jupiter: { mountScale: 0.72, reinX: 0.12, reinZ: 0.14, lift: 0.12, seatZ: 0.42, seatDy: 0, height: 1.0, faceYaw: 0, tune: {} },
  /** Saturn trike (trikeMount.ts): the pink jelly body is 1.0 long = one figure height; the pelvis rides 0.07 above the cushion; the rider is the same size as on the planets (height 1.0). seatZ is unused (the seat anchor comes from trike-body.anchors.json) */
  trike: { clipBehind: 0.03, mountScale: 1, reinX: 0.12, reinZ: 0.14, lift: 0.0, seatZ: 0.5, seatDy: 0, height: 0.95, faceYaw: 0, tune: { ...TRIKE_TUNE } },
  /** Venus cloud Bati (venusCloudMount.ts, public/lab/planet-mini/venus-cloud.glb): the cloud body is 1.3 long = 1.37 figure heights; the rider sits sunk into the cloud (seat y is set by the mount), legs together inside the puffs, facing the Bati's face (+z) */
  venuscloud: { mountScale: 1, reinX: 0.1, reinZ: 0.12, lift: 0, seatZ: 0.5, seatDy: 0, height: 0.95, faceYaw: 0, tune: { ...BOWL_TUNE, footDy: -0.22, arm: 0.5, lean: 0.05 } },
  /** Pluto penguin Bati (plutoPenguinMount.ts): a 1.15 long pink jelly body, the rider sits on its back sunk 0.2 into the jelly, legs together, facing the Bati's face (+z); the scarf stays with the rider */
  penguin: { mountScale: 1, reinX: 0.1, reinZ: 0.12, lift: 0, seatZ: 0.5, seatDy: 0, height: 0.95, faceYaw: 0, tune: { ...BOWL_TUNE, footDy: -0.2, arm: 0.5, lean: 0.05 } },
  /** Neptune whale Bati (neptuneWhaleMount.ts): a 1.3 long round pink jelly whale, the rider sits on its back sunk into the jelly, legs together, facing the Bati's face (+z); the scarf stays with the rider */
  whale: { mountScale: 1, reinX: 0.1, reinZ: 0.12, lift: 0, seatZ: 0.5, seatDy: 0, height: 0.95, faceYaw: 0, tune: { ...BOWL_TUNE, footDy: -0.2, arm: 0.5, lean: 0.05 } },
  /** Mars popcorn cart Bati (marsCartMount.ts): a 1.45 long cart, the rider sits IN the popcorn hollow behind the Bati, legs together under the popcorn, hands toward the Bati's head, facing +z */
  popcart: { mountScale: 1, reinX: 0.1, reinZ: 0.12, lift: 0, seatZ: 0.5, seatDy: 0, height: 0.95, faceYaw: 0, tune: { ...BOWL_TUNE, footDy: -0.2, arm: 0.55, lean: 0.05 } },
  /** Uranus Bati candidates (uranusBatiMount.ts): the spinning top and the saucer; the rider sits on the flat behind the tuft, legs together, facing the Bati's face (+z) */
  uranustop: { mountScale: 1, reinX: 0.1, reinZ: 0.1, lift: 0, seatZ: 0.5, seatDy: 0, height: 0.95, faceYaw: 0, tune: { ...BOWL_TUNE, footDy: -0.2, arm: 0.5, lean: 0.14 } },
  uranussaucer: { mountScale: 1, reinX: 0.1, reinZ: 0.1, lift: 0, seatZ: 0.5, seatDy: 0, height: 0.95, faceYaw: 0, tune: { ...BOWL_TUNE, footDy: -0.2, arm: 0.5, lean: 0.14 } },
  mercury: { mountScale: 1, bowl: { r: 0.32, depth: 0.3, dy: 0 }, reinX: 0.12, reinZ: 0.14, lift: -0.07, seatZ: 0.5, seatDy: 0, height: 1.0, faceYaw: 0, tune: { ...BOWL_TUNE } },
};
export type Mount = { bati: BatiCompanion; form: RideForm; root: THREE.Group; seatNode: THREE.Object3D; box: THREE.Box3; width: number; length: number; bodyMeshes: THREE.Mesh[]; /** the mount's width before the mountScale (the rider's size unit) */ unit: number; /** Mercury: the cavity mesh (bowl + rim, 1 draw) */ bowl?: THREE.Mesh };

const underGlasses = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name === 'batiGlasses' || p.name === 'batiArms' || p.name === 'batiCap') return true; return false; };
const isBody = (m: THREE.Mesh) => !underGlasses(m) && !(m.geometry as THREE.BufferGeometry).type.includes('Plane') && (m.material as THREE.Material).side !== THREE.BackSide && m.visible;
/** build the mount (createBati, solo) and measure its body: the seat node is a child of the animated carrier group so the mount's own bob / squash moves it */
export async function createMount(form: BatiRideForm, tune: MountTune = MOUNT_TUNE[form], opts: { glasses?: boolean } = {}): Promise<Mount> {
  const bati = await createBati(form, opts); bati.tick(0.016);
  if (tune.mountScale !== 1) for (const c of bati.root.children) c.scale.multiplyScalar(tune.mountScale);
  bati.root.updateMatrixWorld(true);
  const bodyMeshes: THREE.Mesh[] = []; bati.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && isBody(m)) bodyMeshes.push(m); });
  const box = new THREE.Box3(); for (const m of bodyMeshes) box.union(new THREE.Box3().setFromObject(m));
  const inv = new THREE.Matrix4().copy(bati.root.matrixWorld).invert(); box.applyMatrix4(inv);
  const width = box.max.x - box.min.x, length = box.max.z - box.min.z;
  // the carrier = the parent of the biggest body mesh (the group the mount's tick squashes / bobs)
  let big: THREE.Mesh | null = null, bs = 0; for (const m of bodyMeshes) { const s = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); const v = s.x * s.y * s.z; if (v > bs) { bs = v; big = m; } }
  const carrier = (big?.parent ?? bati.root) as THREE.Object3D;
  const seatNode = new THREE.Object3D(); seatNode.name = 'riderSeat'; carrier.add(seatNode);
  const cx = (box.min.x + box.max.x) / 2 + (tune.seatDx ?? 0) * width, z = box.min.z + tune.seatZ * length;
  // the back surface height at the seat: ray down through the body meshes
  const ray = new THREE.Raycaster(new THREE.Vector3(cx, box.max.y + 1, z).applyMatrix4(bati.root.matrixWorld), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(bodyMeshes, false)[0];
  const y = (hit ? bati.root.worldToLocal(hit.point.clone()).y : box.max.y - 0.1 * (box.max.y - box.min.y)) + tune.seatDy * (box.max.y - box.min.y);
  const world = new THREE.Vector3(cx, y, z).applyMatrix4(bati.root.matrixWorld); carrier.worldToLocal(world); seatNode.position.copy(world);
  let bowl: THREE.Mesh | undefined;
  if (tune.bowl) { // Mercury: a hollow bowl (inner wall + outer wall + a clean rim torus, merged: 1 draw) whose rim sits on the bell's top; the rider's lower body is inside it
    const R = tune.bowl.r * width, D = tune.bowl.depth * width, rimY = y + tune.bowl.dy * width; /* y = the bell's surface at the seat */
    bowl = buildBowl(R, D); const cs = carrier.getWorldScale(new THREE.Vector3()).x / bati.root.getWorldScale(new THREE.Vector3()).x; bowl.scale.setScalar(1 / cs); bowl.userData.carrierScale = cs; const wp = new THREE.Vector3(cx, rimY, z).applyMatrix4(bati.root.matrixWorld); carrier.worldToLocal(wp); bowl.position.copy(wp); carrier.add(bowl);
    seatNode.position.copy(wp);
  }
  return { bati, form, root: bati.root, seatNode, box, width, length, bodyMeshes, unit: width / tune.mountScale, bowl };
}

export type Rider = {
  animal: Animal3d; group: THREE.Group; mount: Mount; tune: RideTune;
  setStyle(colour: MemberColorId, look?: LookId | null, robe?: RobeId): Promise<void>;
  /** advance by dt: mount tick, seat follow, pose. `flapDt` (default dt) = the time the mount's own flap / bob advances by (a plaza flaps faster when it moves); dt (REAL time) is what the velocity / acceleration of the pose is measured with */
  update(dt: number, flapDt?: number): void; time: number;
  dispose(): void;
};
const eul = new THREE.Euler(0, 0, 0, 'YXZ');
const sm0 = (root: THREE.Object3D): THREE.Mesh | null => { let m: THREE.Mesh | null = null; root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !m) m = o as THREE.Mesh; }); return m; };
export async function createRider(animalId: ProfileAnimalId, colour: MemberColorId, look: LookId | null, mount: Mount, over: Partial<MountTune> & { tune?: Partial<RideTune>; robe?: RobeId } = {}): Promise<Rider> {
  const mt = { ...MOUNT_TUNE[mount.form], ...over, tune: { ...MOUNT_TUNE[mount.form].tune, ...(over.tune ?? {}) } };
  const animal = await loadAnimal3d(animalId); await animal.setStyle(colour, look, over.robe ?? DEFAULT_ROBE);
  if (!animal.rig) throw new Error('rider: the animal has no rig');
  const rig = animal.rig;
  // seated skin (seatedSkin.ts): the skirt lets go of the thighs so the hem can be draped by the pose (own geometry clone, the published one stays untouched for walking / chat)
  if (mt.seatedSkin !== false) { let sm: THREE.SkinnedMesh | null = null; animal.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && !sm) sm = o as THREE.SkinnedMesh; }); const d0 = rig.dims; if (sm) useSeatedSkin(sm as THREE.SkinnedMesh, { ...(mt.seatOpts ?? {}), hemY: d0.hips[1] - 0.14, axis: { x0: d0.x0, dx: d0.hipL[0] - d0.x0, z: d0.hipL[2] } }); }
  if (mt.doubleSide !== false) { const m0 = sm0(animal.root)?.material; if (m0 && !Array.isArray(m0)) makeTwoSided(m0); }
  const tune: RideTune = { ...RIDE_DEFAULT, armK: Math.min(1, Math.max(0.15, rig.dims.gait.armSwing)), ...(mt.tune.mode === 'side' ? RIDE_SIDE : {}), ...mt.tune };
  const group = new THREE.Group(); group.name = 'rider'; mount.root.add(group);
  // seat hiding: nothing of the animal shows below the mount's underside (legs / hem hanging through a belly or a cloud)
  const clipMat = animal.material as THREE.Material; const clipB = (clipMat as THREE.ShaderMaterial).isShaderMaterial ? installClipBelow(clipMat as THREE.ShaderMaterial) : null; const clipY = clipB && mt.clipBelow !== false ? mountUnderside(mount, mt.clipPct ?? 0.85) : null; const clipInv = new THREE.Matrix4(); const clipZ = clipB && mt.clipBehind !== undefined && clipY !== null ? (() => { const z = mountRearZ(mount, clipY, clipY + 0.3 * mount.length); return z === null ? -1e9 : z + mt.clipBehind * mount.length; })() : -1e9;
  const s = mt.height * mount.unit; // figure height in mount-root units
  const hips = rig.dims.hips; const hipsRest = rig.bones.hips.position.clone();
  animal.root.scale.setScalar(s); animal.root.position.set(-hips[0] * s, (-hips[1] + mt.lift) * s, -hips[2] * s); group.add(animal.root);
  // the mount's back as a height field in the rider-group frame (rays down through the body meshes; the group follows the seat, so it stays valid while the mount bobs)
  const seatW = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion();
  const follow = () => { mount.root.updateMatrixWorld(true); mount.seatNode.getWorldPosition(seatW); group.position.copy(mount.root.worldToLocal(seatW.clone())); mount.seatNode.getWorldQuaternion(q); mount.root.getWorldQuaternion(qi).invert(); group.quaternion.copy(qi.multiply(q)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), mt.faceYaw)); };
  follow(); const hf = buildHeightField(mount, group, s);
  // reins: two thin ropes (2 segments each, a little sag) from the rider's hands to the mount's shoulders: ONE InstancedMesh = 1 draw, 4 x 12 tris
  const rw = (0.0035 * mount.width) / 0.54; const reinGeo = new THREE.CylinderGeometry(rw, rw, 1, 5); reinGeo.translate(0, 0.5, 0); const reinMat = new THREE.MeshBasicMaterial({ color: 0x8a5a3a });
  const reinMesh = new THREE.InstancedMesh(reinGeo, reinMat, 4); reinMesh.frustumCulled = false; reinMesh.name = 'rein'; mount.root.add(reinMesh);
  const reinAnchor = [1, -1].map((sd) => new THREE.Vector3(sd * mt.reinX * mount.width, hf.at(sd * mt.reinX * mount.width, mt.reinZ * mount.length) + 0.004, mt.reinZ * mount.length));
  const mm = new THREE.Matrix4(), UPY = new THREE.Vector3(0, 1, 0), qq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const setSeg = (i: number, a: THREE.Vector3, b: THREE.Vector3) => { const dv = b.clone().sub(a); const L = dv.length(); qq.setFromUnitVectors(UPY, dv.normalize()); mm.compose(a, qq, one.set(1, L, 1)); reinMesh.setMatrixAt(i, mm); };
  const lagP = new Lag(), lagR = new Lag(), lagB = new Lag(70, 9);
  const prev = new THREE.Vector3(), vel = new THREE.Vector3(), pvel = new THREE.Vector3(), acc = new THREE.Vector3(), tmp = new THREE.Vector3();
  let first = true; let sp = 0;
  const r: Rider = { animal, group, mount, tune, time: 0,
    setStyle: (c, l, ro) => animal.setStyle(c, l, ro ?? DEFAULT_ROBE),
    update(dt, flapDt) {
      dt = Math.min(0.05, Math.max(1e-4, dt)); r.time += dt; mount.bati.tick(flapDt === undefined ? dt : Math.min(0.1, Math.max(0, flapDt))); mount.root.updateMatrixWorld(true); if (clipB && clipY !== null) clipB.set(clipInv.copy(mount.root.matrixWorld).invert(), clipY, clipZ);
      // seat follow: position + rotation of the seat node in the mount root's frame (the carrier's scale is dropped)
      follow();
      // the mount's motion in the rider's frame (heights = rider heights)
      const wp = group.getWorldPosition(tmp.set(0, 0, 0)); const inv = new THREE.Quaternion(); group.getWorldQuaternion(inv).invert();
      if (first) { prev.copy(wp); first = false; }
      vel.copy(wp).sub(prev).divideScalar(dt / (1 / Math.max(1e-6, s * mount.root.getWorldScale(new THREE.Vector3()).x))).applyQuaternion(inv); prev.copy(wp);
      acc.copy(vel).sub(pvel).divideScalar(dt); pvel.copy(vel);
      sp += (Math.min(1, vel.length() / 1.2) - sp) * Math.min(1, dt * 3);
      const accN = acc.clone().multiplyScalar(0.05);
      const p = lagP.step(-accN.z * 0.12, dt), rl = lagR.step(accN.x * 0.12, dt), b = lagB.step(accN.y * 0.12, dt);
      const pose = ridePose(tune, { t: r.time, vel: [vel.x, vel.y, vel.z], acc: [acc.x, acc.y, acc.z], flap: (r.time * 6.5) / (2 * Math.PI), speed01: sp }, { pitch: p, roll: rl, bob: b });
      for (const n of BONE_NAMES) { const e = pose.e[n as BoneName]; if (e) rig.bones[n].quaternion.setFromEuler(eul.set(e[0], e[1], e[2])); else rig.bones[n].quaternion.identity(); }
      rig.bones.hips.position.set(hipsRest.x + pose.hips[0], hipsRest.y + pose.hips[1], hipsRest.z + pose.hips[2]);
      // reins: hand -> shoulder anchor (both in the mount root frame), a small sag in the middle
      reinMesh.visible = tune.reins; if (tune.reins) { [1, -1].forEach((sd, k) => { const hand = rig.bones[(sd === 1 ? 'handL' : 'handR') as BoneName]; hand.getWorldPosition(tmp); const h = mount.root.worldToLocal(tmp.clone()); const an = mount.root.worldToLocal(group.localToWorld(reinAnchor[k].clone())); const mid = h.clone().lerp(an, 0.5); mid.y -= 0.09 * mount.width; setSeg(k * 2, h, mid); setSeg(k * 2 + 1, mid, an); }); reinMesh.instanceMatrix.needsUpdate = true; }
      // feet: planted on the mount's back (IK), the toes swing a little
      const d = rig.dims; const hp = new THREE.Vector3(d.hips[0] + pose.hips[0], d.hips[1] + pose.hips[1], d.hips[2] + pose.hips[2]); const Rp = rig.bones.hips.quaternion;
      for (const side of [1, -1] as const) {
        const f = side === 1 ? tune.footL : tune.footR; const mx = d.hips[0] + f[0], mz = d.hips[2] + f[1] + 0.012 * Math.sin(r.time * 1.3 + side);
        const gx = (mx - d.hips[0]) * s, gz = (mz - d.hips[2]) * s; const sy = hf.at(gx, gz); const slope = hf.slope(gx, gz);
        const mySurf = (sy - mt.lift * s) / s + d.hips[1] + d.ankleY * 0.85 + tune.ankleUp;
        const my = tune.footDy === null ? mySurf : (tune.footClamp ? Math.max(mySurf, hp.y + tune.footDy) : hp.y + tune.footDy);
        const ik = legIK(d, hp, Rp, side, new THREE.Vector3(mx, my, mz), new THREE.Vector3(...(side === 1 ? tune.poleL : tune.poleR)), -slope * 0.8);
        const S = side === 1 ? 'L' : 'R'; rig.bones[('upperLeg' + S) as BoneName].quaternion.copy(ik.upper); rig.bones[('lowerLeg' + S) as BoneName].quaternion.copy(ik.lower); rig.bones[('foot' + S) as BoneName].quaternion.copy(ik.foot);
      }
    },
    dispose() { group.removeFromParent(); reinMesh.removeFromParent(); reinMesh.dispose(); if (mount.bowl) { /* the bowl belongs to the mount */ } reinGeo.dispose(); reinMat.dispose(); animal.dispose(); },
  };
  return r;
}

export type HeightField = { at(x: number, z: number): number; slope(x: number, z: number): number };
/** the mount's body surface seen from above, in the frame of `frame` (y up in that frame): a regular grid of rays (units of the frame's parent) */
export function buildHeightField(mount: Mount, frame: THREE.Object3D, s: number): HeightField {
  const N = 25, X = mount.width * 0.7, Z0 = -mount.length * 0.5, Z1 = mount.length * 0.9; const ys = new Float32Array(N * N).fill(NaN);
  mount.root.updateMatrixWorld(true); frame.updateMatrixWorld(true); const ray = new THREE.Raycaster(); const dirW = new THREE.Vector3(0, -1, 0).transformDirection(frame.matrixWorld);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = -X + (2 * X * i) / (N - 1), z = Z0 + ((Z1 - Z0) * j) / (N - 1); const o = new THREE.Vector3(x, 2, z).applyMatrix4(frame.matrixWorld); ray.set(o, dirW); const h = ray.intersectObjects(mount.bodyMeshes, false)[0]; if (h) ys[i * N + j] = frame.worldToLocal(h.point.clone()).y; }
  // fill holes with the nearest valid value
  const valid = ys.reduce((a, v) => a + (Number.isNaN(v) ? 0 : 1), 0); const lo = valid ? Math.min(...Array.from(ys).filter((v) => !Number.isNaN(v))) : -0.3;
  for (let k = 0; k < ys.length; k++) if (Number.isNaN(ys[k])) ys[k] = lo;
  const at = (x: number, z: number) => { const fx = Math.min(N - 1.001, Math.max(0, ((x + X) / (2 * X)) * (N - 1))), fz = Math.min(N - 1.001, Math.max(0, ((z - Z0) / (Z1 - Z0)) * (N - 1))); const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; const g = (a: number, b: number) => ys[a * N + b]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
  void s; return { at, slope: (x, z) => { const e = mount.length * 0.05; return Math.atan2(at(x, z + e) - at(x, z - e), 2 * e); } };
}

/** the flight loop the lab and the videos use: a figure-of-eight with bank and pitch, period 4 s (the mount's own wing flaps / bob run in its tick) */
export const FLIGHT_PERIOD = 4;
export function flightAt(t: number, root: THREE.Object3D, k = 1) {
  const w = (2 * Math.PI) / FLIGHT_PERIOD;
  root.position.set(0.2 * k * Math.sin(w * t), 0.09 * k * Math.sin(2 * w * t), 0.1 * k * Math.sin(w * t + 0.8));
  root.rotation.set(0.05 * k * Math.cos(2 * w * t), 0.2 * k * Math.sin(w * t), -0.09 * k * Math.cos(w * t));
}

/** a hollow bowl, open at the top: outer wall (jelly pink), inner wall (deeper pink) and a rounded rim torus, vertex-coloured and merged into ONE mesh (1 draw, about 1.3 k triangles); origin = the centre of the rim, y down = the cavity */
export function buildBowl(R: number, D: number): THREE.Mesh {
  const prof = (k: number) => [[R * k, 0], [R * 0.94 * k, -0.2 * D], [R * 0.8 * k, -0.5 * D], [R * 0.55 * k, -0.8 * D], [R * 0.2 * k, -0.96 * D], [0.0001, -D]].map(([x, y]) => new THREE.Vector2(x, y));
  const col = (g: THREE.BufferGeometry, c: string) => { const n = g.attributes.position.count, k = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  // no rim tube (it read as a handrail): the walls are closed at the top by a thin flat-ish lip ring that is part of the jelly surface (soft jelly colours, lighter at the lip)
  const outer = col(new THREE.LatheGeometry(prof(1.0), 28), '#efe1ee'), inner = col(new THREE.LatheGeometry(prof(0.95), 28), '#e8cde0');
  const lip = new THREE.RingGeometry(R * 0.95, R * 1.0, 32, 1); lip.rotateX(-Math.PI / 2); col(lip, '#f7edf4');
  const geo = mergeGeometries([outer, inner, lip].map((g) => (g.index ? g.toNonIndexed() : g)))!;
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = 'riderBowl'; m.frustumCulled = false; return m;
}
