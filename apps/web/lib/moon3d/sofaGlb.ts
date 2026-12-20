import { DEG, GAZE_UP_DEG, type SeatPose, type V3 } from './params';

/** which real sofa: A (sofa.glb, tall head horn at +x, 1.69 deep) or B (sofa_b.glb, head horn at -x, 2.21 deep). ?sofa=a|b (default b) */
export type SofaVariant = 'a' | 'b';
/** sofa B is FINAL (owner 12/20); ?sofa=a still loads the other one */
export const sofaVariantFrom = (q: string | null): SofaVariant => (q === 'a' ? 'a' : 'b');

/**
 * The real Tripo sofa and cloud ring (public/lab/moon/*.glb). 1 unit = 1 avatar height. Constants + the hand-set seat anchors (tested).
 * Model frame: the sofa's origin is its base centre, its long axis is x (3.0), ~1.7 deep on z, 2.63 tall; ground at y = 0.
 * The viewer (app/lab/moon-assets) lifts the sofa 0.35 above the ring and the ring is 4.4 wide, 1.0 tall.
 */
export const GLB_RING = '/lab/moon/cloudring.glb';
export type GlbSofa = {
  url: string;
  /** +1: the head end (tall horn, pillows) is at +x; -1: at -x */
  dir: 1 | -1;
  /** footprint half sizes of the sofa for walking */
  box: { hx: number; hz: number };
  /** where the feet go (x toward the foot end is -dir) and the lying slope, degrees, from sampling the mattress with a down ray (sofa lifted SOFA_LIFT) */
  foot: { x: number; y: number };
  slopeDeg: number;
  /** lying rows on z: two people side by side */
  seatZ: number[];
  /** how far out on z the player stands before lying down (inside the ring, just off the sofa) */
  approachZ: number;
  /** the small round side table inside the ring, on the foot side */
  table: { x: number; z: number; r: number; h: number };
};
export const GLB_SOFAS: Record<SofaVariant, GlbSofa> = {
  a: { url: '/lab/moon/sofa.glb', dir: 1, box: { hx: 1.55, hz: 0.9 }, foot: { x: -0.1, y: 1.2 }, slopeDeg: 38, seatZ: [0.32, -0.32], approachZ: 1.3, table: { x: -1.15, z: 0.85, r: 0.3, h: 0.5 } },
  b: { url: '/lab/moon/sofa_b.glb', dir: -1, box: { hx: 1.55, hz: 1.15 }, foot: { x: 0.25, y: 1.2 }, slopeDeg: 36, seatZ: [0.4, -0.4], approachZ: 1.45, table: { x: 1.2, z: 1.05, r: 0.3, h: 0.5 } },
};
export const SOFA_LIFT = 0.35;
export const RING_SCALE_Y = 0.6;
/** where the ring's floor is (the ground: the ring is an open cloud ring) */
export const RING_FLOOR = 0;
/** y rotation applied to the sofa (radians); 0 = as modelled */
export const SOFA_YAW = 0;
/** colour multiplier (the plaza's flat light is bright: keep the cream shell no darker than the reference) */
export const SOFA_TINT = 1;
export const RING_TINT = 1;

/**
 * The lying poses of 2 people on the mattress, set by hand from the model's surface (sampled with a down ray, sofa lifted 0.35): the bowl is lowest near
 * the middle, the surface rises toward the HEAD end (pillows, then the tall horn behind). A person lies along x, feet at foot.x, head up the slope at slopeDeg;
 * two people side by side on z. The face looks along the surface normal: up and toward the foot end, the gaze 45 deg up.
 */
export function glbSeats(v: SofaVariant = 'a'): SeatPose[] {
  const S = GLB_SOFAS[v];
  const c = Math.cos(SOFA_YAW), s = Math.sin(SOFA_YAW);
  const rot = (p: V3): V3 => ({ x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c });
  const th = S.slopeDeg * DEG, d = S.dir;
  return S.seatZ.map((z, i) => {
    const up = rot({ x: d * Math.cos(th), y: Math.sin(th), z: 0 });
    const front = rot({ x: -d * Math.sin(th), y: Math.cos(th), z: 0 });
    const foot = rot({ x: S.foot.x, y: S.foot.y, z });
    const origin = { x: foot.x + front.x * 0.2, y: foot.y + front.y * 0.2, z: foot.z + front.z * 0.2 };
    const eye = { x: origin.x + up.x * 1.25 + front.x * 0.5, y: origin.y + up.y * 1.25 + front.y * 0.5, z: origin.z + up.z * 1.25 + front.z * 0.5 };
    const gz = rot({ x: -d * Math.cos(GAZE_UP_DEG * DEG), y: Math.sin(GAZE_UP_DEG * DEG), z: 0 });
    return { slot: i, origin, up, front, approach: rot({ x: S.foot.x - d * 0.1, y: 0, z: z > 0 ? S.approachZ : -S.approachZ }), zone: 0.5, eye, gaze: gz };
  });
}
