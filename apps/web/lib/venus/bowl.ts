import { platformLift, PLATFORM_SCALE } from './platformField';
import { ALL_HALLS, HOUSE, type BowlSpec, type Hall } from './config';

/**
 * The ground of Venus as ONE height function (world y at x, z): rolling cloud terraces with the bowls cut in. A bowl is flat on its pedestal, then rises along a cosine to the rim where the slope is zero
 * (so the cloud plain and the bowl meet softly, no lip). Used by the ground mesh, the booth placement, the rider and the camera, so they all agree. Pure, tested.
 */
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

/**
 * The height of a hall's PANCAKE PLATFORM above the cloud plain at (x, z) (>= 0): My Hall = three stacked discs with soft rounded edges (each edge a smoothstep over about 2.4 units) and, on the +z side (the way you arrive), a broad stair ramp of four steps
 * blended in over +-`steps` radians; the small halls = one disc with a gentle rounded foot. Pure and tested.
 */
export function hallLift(h: BowlSpec & { cx: number; cz: number }, x: number, z: number): number {
  const dx = x - h.cx, dz = z - h.cz, d = Math.hypot(dx, dz); if (d >= h.R) return 0;
  if (h.field) return platformLift(dx / PLATFORM_SCALE.xz, dz / PLATFORM_SCALE.xz) * PLATFORM_SCALE.y; // the Tripo platform: walk the model's own surface
  let layered = 0;
  if (h.layers) { let prev = 0; for (const [r, hh] of h.layers) { layered += (hh - prev) * smooth((r - d) / 2.4); prev = hh; } } else layered = h.lift * smooth((h.R - d) / (h.R - h.pedestalR));
  if (!h.steps) return layered;
  // the broad STEPS (+z side): 8 real treads over the run from the foot to the flat top, risers smoothed over 0.6 units; the wedge is exactly the steps inside +-(steps - 0.18) rad and blends to the layered edge over the last 0.1 rad
  const ang = Math.abs(Math.atan2(dx, dz)); const w = smooth((h.steps - ang) / 0.1); if (w <= 0) return layered;
  const n = 8, run = h.R - h.pedestalR; const u = Math.max(0, Math.min(n, ((h.R - d) / run) * n)); const f = Math.floor(Math.min(u, n - 1e-9)); const tread = h.lift * (f / n); const next = h.lift * Math.min(1, (f + 1) / n); const fr = u - f; const ramp = tread + (next - tread) * smooth((fr - (1 - 0.6 / (run / n))) / (0.6 / (run / n)));
  return layered + (ramp - layered) * w;
}
/** the top height of a hall (the flat top) */
export const hallTop = (h: BowlSpec): number => h.lift;

/** the soft terrace relief outside the bowls (0 .. about 0.9 high), fading to nothing near every rim so the bowls stay clean */
function terrace(x: number, z: number): number {
  const a = Math.sin(x * 0.09 + 1.3) * Math.cos(z * 0.07 - 0.4) + 0.5 * Math.sin((x + z) * 0.16 + 2.1) + 0.25 * Math.sin(x * 0.31 - z * 0.27);
  let near = Infinity;
  for (const h of ALL_HALLS) near = Math.min(near, Math.hypot(x - h.cx, z - h.cz) - h.R);
  return Math.max(0, 0.45 + 0.3 * a) * smooth((near - 3) / 12) + lumpAt(x, z) * smooth((near - 1) / 6);
}
/**
 * The MOKOMOKO lumps (owner 2027-01-01: the floor should feel like fluffy cotton-candy / whipped-cream cloud): rounded cumulus bumps on top of the terraces, a big lobe (about 9 units across, 0.5 high) and a small one (about 4 across, 0.16 high),
 * each a soft dome (smoothstep of a product of sines, so the tops are round and the valleys are wide and flat). Pure; faded to 0 near every bowl rim by `terrace` so the bowls stay clean, and gone on the house terrace by the pad blend.
 */
export function lumpAt(x: number, z: number): number {
  const dome = (t: number) => { const u = smooth((t + 0.15) / 1.0); return u * u; };
  const big = dome(Math.sin(x * 0.34 + Math.sin(z * 0.21) * 1.4) * Math.sin(z * 0.31 + Math.sin(x * 0.19) * 1.2));
  const small = dome(Math.sin(x * 0.83 + 1.1 + Math.sin(z * 0.6) * 0.9) * Math.sin(z * 0.79 - 0.7 + Math.sin(x * 0.55) * 0.8));
  return 0.5 * big + 0.16 * small;
}
/** the world height of the flat terrace the house mushroom stands on (the bowl's height at its centre) */
export const HOUSE_PAD_Y = ((): number => hallLift(ALL_HALLS[0], HOUSE.x, HOUSE.z))();
function bowlGround(x: number, z: number): number {
  let lift = 0;
  for (const h of ALL_HALLS) lift = Math.max(lift, hallLift(h, x, z));
  return terrace(x, z) + lift;
}
export function groundHeight(x: number, z: number): number {
  const base = bowlGround(x, z); const d = Math.hypot(x - HOUSE.x, z - HOUSE.z);
  if (d >= HOUSE.padR + HOUSE.blend) return base;
  return base + (HOUSE_PAD_Y - base) * (1 - smooth((d - HOUSE.padR) / HOUSE.blend));
}
/** the ground normal-ish slope: (dy/dx, dy/dz) by central differences */
export function groundSlope(x: number, z: number, e = 0.25): { sx: number; sz: number } {
  return { sx: (groundHeight(x + e, z) - groundHeight(x - e, z)) / (2 * e), sz: (groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e) };
}
/** the bowl whose rim contains the point, or null */
export function hallAt(x: number, z: number, grow = 0): Hall | null {
  for (const h of ALL_HALLS) if (Math.hypot(x - h.cx, z - h.cz) < h.R + grow) return h;
  return null;
}
/** a lying spot on the platform top: at the angle of `from` (the way the rider came in), at `frac` of the way from the pedestal to the rim */
export function lieSpotOf(h: Hall, from: { x: number; z: number }, frac: number): { x: number; z: number; bodyYaw: number } {
  const a = Math.atan2(from.x - h.cx, from.z - h.cz); // angle from the centre toward the rider (0 = +z)
  // the 推しホール are DONUTS: the hole is only about 4 wide, so visitors lie on the pedestal inside it, not up the slope (My Hall keeps the wide bowl)
  const r = h.kind === 'oshi' ? 2.2 * (0.3 + 0.7 * frac) : 5.7 + 2.2 * frac; // on the flat top: the donuts' hole / My Hall's lying pad between the booth and the house
  const x = h.cx + Math.sin(a) * r, z = h.cz + Math.cos(a) * r;
  // the body lies along the slope with the HEAD uphill (toward the rim): the head points away from the centre
  return { x, z, bodyYaw: Math.atan2(Math.sin(a), Math.cos(a)) };
}

/** the rider's extra height on the house stair: 0 at 2.6 units from the door spot up to `HOUSE.stairRise` at the door (a smooth ramp, the treads are not modelled one by one) */
export function houseLift(x: number, z: number): number { const d = Math.hypot(x - HOUSE.doorStand.x, z - HOUSE.doorStand.z); const k = 1 - Math.min(1, d / 2.6); return HOUSE.stairRise * k * k * (3 - 2 * k); }

/** the walk over a favourite's donut wall: the rider climbs the cream steps, crosses the crest and steps down into the cloud bed (the wall is about 6 high, its crest at radius 6.5); 0 away from the wall. Used only while walking in, so the rider stays visible. */
export function oshiWallLift(x: number, z: number): number {
  for (const h of ALL_HALLS) { if (h.kind !== 'oshi') continue; const d = Math.hypot(x - h.cx, z - h.cz); if (d < 11) { const t = (d - 6.5) / 2.0; return 5.4 * Math.exp(-t * t); } }
  return 0;
}
