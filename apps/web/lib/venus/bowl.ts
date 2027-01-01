import { ALL_HALLS, HOUSE, type BowlSpec, type Hall } from './config';

/**
 * The ground of Venus as ONE height function (world y at x, z): rolling cloud terraces with the bowls cut in. A bowl is flat on its pedestal, then rises along a cosine to the rim where the slope is zero
 * (so the cloud plain and the bowl meet softly, no lip). Used by the ground mesh, the booth placement, the rider and the camera, so they all agree. Pure, tested.
 */
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

/** depth below the rim plane (>= 0) of one bowl at distance d from its centre */
export function bowlDepthAt(b: BowlSpec, d: number): number {
  if (d >= b.R) return 0;
  if (d <= b.pedestalR) return b.depth;
  const t = (d - b.pedestalR) / (b.R - b.pedestalR);
  return b.depth * 0.5 * (1 + Math.cos(Math.PI * t));
}
/** the steepest slope of a bowl (rise over run) */
export const bowlMaxSlope = (b: BowlSpec): number => (b.depth * Math.PI) / (2 * (b.R - b.pedestalR));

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
export const HOUSE_PAD_Y = ((): number => { const d = Math.hypot(HOUSE.x, HOUSE.z); return -bowlDepthAt(ALL_HALLS[0], d); })();
function bowlGround(x: number, z: number): number {
  let depth = 0;
  for (const h of ALL_HALLS) { const d = bowlDepthAt(h, Math.hypot(x - h.cx, z - h.cz)); if (d > depth) depth = d; }
  return terrace(x, z) - depth;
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
/** a lying spot on the slope: at the angle of `from` (the way the rider came in), at `frac` of the way from the pedestal to the rim */
export function lieSpotOf(h: Hall, from: { x: number; z: number }, frac: number): { x: number; z: number; bodyYaw: number } {
  const a = Math.atan2(from.x - h.cx, from.z - h.cz); // angle from the centre toward the rider (0 = +z)
  // the 推しホール are DONUTS: the hole is only about 4 wide, so visitors lie on the pedestal inside it, not up the slope (My Hall keeps the wide bowl)
  const r = h.kind === 'oshi' ? h.pedestalR * (0.3 + 0.7 * frac) : h.pedestalR + (h.R - h.pedestalR) * frac;
  const x = h.cx + Math.sin(a) * r, z = h.cz + Math.cos(a) * r;
  // the body lies along the slope with the HEAD uphill (toward the rim): the head points away from the centre
  return { x, z, bodyYaw: Math.atan2(Math.sin(a), Math.cos(a)) };
}

/** the rider's extra height on the house stair: 0 at 2.6 units from the door spot up to `HOUSE.stairRise` at the door (a smooth ramp, the treads are not modelled one by one) */
export function houseLift(x: number, z: number): number { const d = Math.hypot(x - HOUSE.doorStand.x, z - HOUSE.doorStand.z); const k = 1 - Math.min(1, d / 2.6); return HOUSE.stairRise * k * k * (3 - 2 * k); }
