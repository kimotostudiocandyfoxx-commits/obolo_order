// The sky <-> race camera rig (SATURN-DESIGN b8, RaceCamera.ts). ONE scalar t (0 = sky, 1 = chase) is driven by whether the trike is on a record; t is a critically damped spring (no overshoot,
// interruptible: reversing mid-way keeps the velocity, ~1.4 s down / ~1.2 s up). The pose is interpolated in SPHERICAL form round a look-at target (target, distance, pitch, yaw) so the camera travels on an
// arc, never a straight dive. FOV eases with t. Bank is a low-passed yaw rate, <= 3 deg, race mode only. No shake, no bob, no speed FOV push. Reduced motion: a 0.6 s veil + straight cut to a fixed chase pose,
// no bank, no FOV change. Pure maths: the three.js camera just copies `pos / look / fov / roll`.
import { CAM, doorCam, type Plate } from './config';
import { wrapPi } from './lanes';

export type V3 = { x: number; y: number; z: number };
export type CamIn = { dt: number; onPlate: boolean; /** on a favourite record's bridge by the door route, or standing at its door: the cottage view */ door?: Plate | null; plate: Plate | null; reduced: boolean; trike: { x: number; z: number; heading: number; yawRate: number; r: number; lateral: number /** r - rMid on the plate */ } };
export type CamOut = { pos: V3; look: V3; fov: number; /** radians */ roll: number; t: number; /** 0..1 dip used by the reduced-motion cross-fade */ veil: number; fogNear: number; fogFar: number; /** Jupiter's ground bend (y -= bend * d^2 round the look-at) */ bend: number };
export type CamState = { t: number; tv: number; yaw: number; bank: number; focus: { x: number; z: number }; init: boolean; redT: number; redShown: 0 | 1; /** 0..1: how far the camera has gone over to the DOOR view of a favourite record */ pw: number; door: Plate | null };

export const createCamera = (): CamState => ({ t: 0, tv: 0, yaw: 0, bank: 0, focus: { x: 0, z: 0 }, init: false, redT: 0, redShown: 0, pw: 0, door: null });
const sm = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpAngle = (a: number, b: number, k: number) => a + wrapPi(b - a) * k;
const dirOf = (yaw: number, pitch: number) => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) });

export function stepCamera(c: CamState, i: CamIn): CamOut {
  const { dt, trike: k } = i; const plate = i.plate; const sc = plate?.camScale ?? 1;
  if (!c.init) { c.init = true; c.yaw = k.heading; c.focus = { x: k.x, z: k.z - CAM.sky.ahead }; }
  const target = i.onPlate ? 1 : 0;
  if (i.reduced) { // a short linear cross-fade: t goes straight over reducedSecs and the pose cuts half way
    const rate = 1 / CAM.reducedSecs; c.t = target > c.t ? Math.min(target, c.t + rate * dt) : Math.max(target, c.t - rate * dt); c.tv = 0;
  } else {
    const w = target > c.t ? CAM.omegaDown : CAM.omegaUp; // down = into the chase
    c.tv += (w * w * (target - c.t) - 2 * w * c.tv) * dt; c.t += c.tv * dt; c.t = Math.max(-0.002, Math.min(1.002, c.t));
  }
  const t = Math.max(0, Math.min(1, c.t));
  // heading low-pass (the chase camera follows the tangent softly)
  const ya = 1 - Math.exp(-dt / CAM.yawLag); c.yaw = lerpAngle(c.yaw, k.heading, ya);
  // bank: low-passed yaw rate, race mode only, never above maxBank
  const bankT = i.reduced ? 0 : Math.max(-1, Math.min(1, -k.yawRate / 0.45)) * (CAM.maxBankDeg * Math.PI / 180) * t;
  c.bank += (bankT - c.bank) * (1 - Math.exp(-dt / CAM.bankLag));
  // sky pose: follows the middle of the scene a little toward the trike
  const sky = CAM.sky; const cp = plate ?? { cx: k.x, cz: k.z };
  const fa = 1 - Math.exp(-dt / sky.lag); c.focus.x += (k.x - c.focus.x) * fa; c.focus.z += (k.z - sky.ahead - c.focus.z) * fa; // Jupiter's follow: the look-at sits ahead of the hero (up the screen), the hero low in the frame
  void cp;
  const skyT = { x: c.focus.x, y: 0, z: c.focus.z }; const skyPitch = sky.pitchDeg * Math.PI / 180;
  // chase pose: behind the trike, the camera follows 60 % of its lateral lane move (it lags softly, never snaps)
  const ch = CAM.chase; const fwd = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
  const lat = i.onPlate || t > 0.01 ? k.lateral : 0; // radial shift: the camera sits at rMid + 0.6 * lateral, so the trike moves 40 % across the screen
  const rad = plate ? { x: (k.x - plate.cx), z: (k.z - plate.cz) } : { x: 0, z: 0 }; const rl = Math.hypot(rad.x, rad.z) || 1; const ro = { x: rad.x / rl, z: rad.z / rl };
  const shift = -(1 - ch.laneFollow) * lat;
  const small = !!plate && plate.kind === 'oshi'; const oc = CAM.oshiChase; const height = small ? oc.height : ch.height * sc;
  const out_ = i.onPlate ? CAM.outward * sc : 0; // the camera sits outside the lane (away from the record's centre): the curve reads gently
  // a favourite record is a small circle: look along the CHORD to the lane ahead (the heading turned inward), from behind and above, so the next row of 3 is always in the picture, right above the rider
  const ci = Math.cos(oc.inward), si = Math.sin(oc.inward); const cd0 = { x: fwd.x * ci - ro.x * si, z: fwd.z * ci - ro.z * si }, cl = Math.hypot(cd0.x, cd0.z) || 1, cd = { x: cd0.x / cl, z: cd0.z / cl };
  const camXZ = small ? { x: k.x - cd.x * oc.behind + ro.x * shift, z: k.z - cd.z * oc.behind + ro.z * shift } : { x: k.x - fwd.x * ch.behind * sc + ro.x * (shift + out_), z: k.z - fwd.z * ch.behind * sc + ro.z * (shift + out_) };
  const lookC = small ? { x: k.x + cd.x * oc.ahead + ro.x * shift * 0.5, y: oc.lookY, z: k.z + cd.z * oc.ahead + ro.z * shift * 0.5 } : { x: k.x + fwd.x * ch.ahead * sc + ro.x * shift * 0.5, y: ch.lookY * sc, z: k.z + fwd.z * ch.ahead * sc + ro.z * shift * 0.5 };
  const off = { x: camXZ.x - lookC.x, y: height - lookC.y, z: camXZ.z - lookC.z };
  const chDist = Math.hypot(off.x, off.y, off.z), chPitch = Math.asin(off.y / chDist), chYaw = Math.atan2(off.x, off.z);
  // reduced: a fixed chase pose and a straight cut at the middle of the fade
  let pos: V3, look: V3, fov: number, veil = 0;
  if (i.reduced) {
    const chase = t >= 0.5; veil = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * (t > 0 && t < 1 ? 1 : 0);
    if (chase) { pos = { x: camXZ.x, y: height, z: camXZ.z }; look = lookC; } else { const d = dirOf(0, skyPitch); pos = { x: skyT.x + d.x * sky.dist, y: d.y * sky.dist, z: skyT.z + d.z * sky.dist }; look = skyT; }
    fov = CAM.reducedFov;
  } else {
    const e = t; // t is already a smooth spring: blend the spherical parameters with it
    const tgt = { x: lerp(skyT.x, lookC.x, e), y: lerp(skyT.y, lookC.y, e), z: lerp(skyT.z, lookC.z, e) };
    const dist = Math.exp(lerp(Math.log(sky.dist), Math.log(chDist), e)), pitch = lerp(skyPitch, chPitch, e), yaw = lerpAngle(0, chYaw, e);
    const d = dirOf(yaw, pitch); pos = { x: tgt.x + d.x * dist, y: tgt.y + d.y * dist, z: tgt.z + d.z * dist }; look = tgt; fov = lerp(sky.fov, ch.fov, e);
  }
  // behind My Record the follow camera would stand in the gramophone: it rises over the house (eased by where it stands, so it moves with the ride)
  { const d0 = Math.hypot(pos.x, pos.z), ov = CAM.over; pos.y += ov.lift * (1 - sm((d0 - ov.near) / (ov.far - ov.near))) * (1 - sm(t * 1.6)) * sm((-k.z - 4) / 10); }
  // the DOOR view: the cottage whole, its door to the camera, the rider coming up the bridge in front of it
  if (i.door) c.door = i.door; const pwT = i.door ? 1 : 0; c.pw = i.reduced ? pwT : c.pw + (pwT - c.pw) * (1 - Math.exp(-dt / CAM.door.secs));
  if (c.door && c.pw > 0.001) { const q = c.door, D = CAM.door, e = sm(c.pw); pos = { x: lerp(pos.x, doorCam(q).x, e), y: lerp(pos.y, D.y, e), z: lerp(pos.z, doorCam(q).z, e) }; look = { x: lerp(look.x, q.cx, e), y: lerp(look.y, D.lookY, e), z: lerp(look.z, q.cz + D.lookZ, e) }; fov = lerp(fov, D.fov, e); }
  const fe = t;
  return { pos, look, fov, roll: c.bank, t, veil, fogNear: lerp(CAM.fog.skyNear, CAM.fog.chaseNear, fe), fogFar: lerp(CAM.fog.skyFar, CAM.fog.chaseFar, fe), bend: lerp(CAM.bend.sky, CAM.bend.chase, fe) };
}
