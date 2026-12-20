import { DEG, GAZE_UP_DEG, type SeatPose, type V3 } from './params';

/**
 * The real Tripo sofa and cloud ring (public/lab/moon/*.glb). 1 unit = 1 avatar height. Constants + the hand-set seat anchors (tested).
 * Model frame: the sofa's origin is its base centre, its long axis is x (3.0), ~1.7 deep on z, 2.63 tall; ground at y = 0.
 * The viewer (app/lab/moon-assets) lifts the sofa 0.35 above the ring and the ring is 4.4 wide, 1.0 tall.
 */
export const GLB_SOFA = { sofaUrl: '/lab/moon/sofa.glb', ringUrl: '/lab/moon/cloudring.glb' };
export const SOFA_LIFT = 0.35;
export const RING_SCALE_Y = 0.6;
/** where the ring's floor is (the top of the cloud floor the table and the player stand on) */
export const RING_FLOOR = 0;
/** y rotation applied to the sofa (radians); 0 = as modelled */
export const SOFA_YAW = 0;
/** footprint half sizes of the sofa for walking */
export const SOFA_BOX = { hx: 1.55, hz: 0.9 };
/** colour multiplier (the plaza's flat light is bright: keep the cream shell no darker than the reference) */
export const SOFA_TINT = 1;
export const RING_TINT = 1;
/** the small round side table inside the ring, beside the sofa's open side */
export const GLB_TABLE = { x: -1.15, z: 0.85, r: 0.3, h: 0.5 };

/**
 * The lying poses of 2 people on the mattress, set by hand from the model's surface (sampled with a down ray, sofa lifted 0.35): the bowl is lowest at
 * x ~ -0.25 (y 1.19), the surface rises toward +x (the HEAD end: pillows at x 0.5-0.8, the tall horn behind). A person lies along x, feet at x = FOOT_X,
 * head up the slope at SLOPE_DEG; two people side by side on z. The face looks along the surface normal: up and toward -x, the gaze 45 deg up.
 */
export const SEAT_FOOT = { x: -0.1, y: 1.2 };
export const SLOPE_DEG = 38;
export const SEAT_Z = [0.32, -0.32];
export function glbSeats(): SeatPose[] {
  const c = Math.cos(SOFA_YAW), s = Math.sin(SOFA_YAW);
  const rot = (v: V3): V3 => ({ x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c });
  const th = SLOPE_DEG * DEG;
  return SEAT_Z.map((z, i) => {
    const up = rot({ x: Math.cos(th), y: Math.sin(th), z: 0 });
    const front = rot({ x: -Math.sin(th), y: Math.cos(th), z: 0 });
    const foot = rot({ x: SEAT_FOOT.x, y: SEAT_FOOT.y, z });
    const origin = { x: foot.x + front.x * 0.2, y: foot.y + front.y * 0.2, z: foot.z + front.z * 0.2 };
    const eye = { x: origin.x + up.x * 1.25 + front.x * 0.5, y: origin.y + up.y * 1.25 + front.y * 0.5, z: origin.z + up.z * 1.25 + front.z * 0.5 };
    const gz = rot({ x: -Math.cos(GAZE_UP_DEG * DEG), y: Math.sin(GAZE_UP_DEG * DEG), z: 0 });
    return { slot: i, origin, up, front, approach: rot({ x: SEAT_FOOT.x - 0.1, y: 0, z: z > 0 ? 1.3 : -1.3 }), zone: 0.5, eye, gaze: gz };
  });
}
