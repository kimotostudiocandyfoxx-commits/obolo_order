// The sky <-> race camera rig (SATURN-DESIGN b8, RaceCamera.ts). ONE scalar t (0 = sky, 1 = chase) is driven by whether the trike is on a record; t is a critically damped spring (no overshoot,
// interruptible: reversing mid-way keeps the velocity, ~1.4 s down / ~1.2 s up). The pose is interpolated in SPHERICAL form round a look-at target (target, distance, pitch, yaw) so the camera travels on an
// arc, never a straight dive. FOV eases with t. Bank is a low-passed yaw rate, <= 3 deg, race mode only. No shake, no bob, no speed FOV push. Reduced motion: a 0.6 s veil + straight cut to a fixed chase pose,
// no bank, no FOV change. Pure maths: the three.js camera just copies `pos / look / fov / roll`.
import { CAM, type Plate } from './config';
import { wrapPi } from './lanes';

export type V3 = { x: number; y: number; z: number };
export type CamIn = { dt: number; onPlate: boolean; /** arrived at a favourite record's cottage door: the cottage view */ atDoor?: boolean; plate: Plate | null; reduced: boolean; trike: { x: number; z: number; heading: number; yawRate: number; r: number; lateral: number /** r - rMid on the plate */ } };
export type CamOut = { pos: V3; look: V3; fov: number; /** radians */ roll: number; t: number; /** 0..1 dip used by the reduced-motion cross-fade */ veil: number; fogNear: number; fogFar: number; /** Jupiter's ground bend (y -= bend * d^2 round the look-at) */ bend: number };
export type CamState = { t: number; tv: number; yaw: number; bank: number; focus: { x: number; z: number }; init: boolean; redT: number; redShown: 0 | 1; /** 0..1: how far the camera has left the riding position for the PLACE view of a favourite record */ pw?: number };

export const createCamera = (): CamState => ({ t: 0, tv: 0, yaw: 0, bank: 0, focus: { x: 0, z: 0 }, init: false, redT: 0, redShown: 0 });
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
  const oshi = !!plate && plate.kind === 'oshi' && !!i.atDoor; /* at a favourite record the camera leaves the riding position and shows the PLACE: its candy cottage whole, door to the camera, seen from the south side and a little above; the rider circles in front */ c.pw = (c.pw ?? 0) + ((oshi ? 1 : 0) - (c.pw ?? 0)) * (1 - Math.exp(-dt / 0.6)); const pw = c.pw;
  const behind = ch.behind * sc, ahead = ch.ahead * sc, height = lerp(ch.height * sc, 4.3, c.pw ?? 0);
  const out_ = i.onPlate ? CAM.outward * sc : 0; // the camera sits outside the lane (away from the record's centre): the curve reads gently
  const camXZ0 = { x: k.x - fwd.x * behind + ro.x * (shift + out_), z: k.z - fwd.z * behind + ro.z * (shift + out_) };
  const ang = plate ? Math.atan2(k.x - plate.cx, k.z - plate.cz) : 0, camAng = Math.max(-1.2, Math.min(1.2, ang * 0.5)); /* the camera orbits slowly after the rider so the rider stays in the picture */ const placeXZ = plate ? { x: plate.cx + Math.sin(camAng) * 10.5, z: plate.cz + Math.cos(camAng) * 10.5 } : camXZ0; const camXZ = plate && pw > 0.001 ? { x: lerp(camXZ0.x, placeXZ.x, pw), z: lerp(camXZ0.z, placeXZ.z, pw) } : camXZ0;
  const lookC0 = { x: k.x + fwd.x * ahead + ro.x * shift * 0.5, y: ch.lookY * sc, z: k.z + fwd.z * ahead + ro.z * shift * 0.5 }; const lookC = plate && pw > 0.001 ? { x: lerp(lookC0.x, plate.cx, pw), y: lerp(lookC0.y, 2.0, pw), z: lerp(lookC0.z, plate.cz, pw) } : lookC0;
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
  const fe = t;
  return { pos, look, fov, roll: c.bank, t, veil, fogNear: lerp(CAM.fog.skyNear, CAM.fog.chaseNear, fe), fogFar: lerp(CAM.fog.skyFar, CAM.fog.chaseFar, fe), bend: lerp(CAM.bend.sky, CAM.bend.chase, fe) };
}
