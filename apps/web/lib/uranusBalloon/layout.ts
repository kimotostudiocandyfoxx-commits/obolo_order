import { MY, OSHI, OSHI_SITES, START } from './config';

/** Where things stand on My Uranus: stone paths, rope fences, painted cards (bushes, pots, plinths, clouds). Pure and deterministic (tested), no three.js. The camera never turns, so the painted cut-outs are always seen from the front, like in the goal paintings. */
export type P2 = readonly [number, number];
export type Path = { pts: readonly P2[]; w: number };
const wob = (t: number, s: number) => Math.sin(t * 7 + s) * 0.9 + Math.sin(t * 13 + s * 2) * 0.4;
const line = (a: P2, b: P2, n: number, s: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = Math.sin(t * Math.PI) * wob(t, s), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [a[0] + dx * t - (dz / l) * k, a[1] + dz * t + (dx / l) * k] as P2; });
export const RING_PATH_R = 21;
export const PATHS: readonly Path[] = [
  { pts: [[0, 54], [0.3, 45], [0.4, 36], [-0.2, 28], [0, START.z], [0.1, 15], [0, 8]], w: 3.7 },
  { pts: Array.from({ length: 65 }, (_, i) => { const a = (i / 64) * Math.PI * 2, r = RING_PATH_R + Math.sin(a * 3) * 0.8; return [Math.sin(a) * r, Math.cos(a) * r] as P2; }), w: 3.4 },
  ...OSHI_SITES.map((s, i) => ({ pts: line([(s.cx / OSHI.ringR) * RING_PATH_R, (s.cz / OSHI.ringR) * RING_PATH_R], [s.cx + OSHI.stand.x * 0.5, s.cz + OSHI.stand.z * 0.5], 8, i * 1.7), w: 3.2 })),
];
/** round stone squares: in front of My Balloon and at the 8 landing places */
export const PADS: readonly { x: number; z: number; r: number }[] = [{ x: 0, z: 8.8, r: 5.2 }, ...OSHI_SITES.map((s) => ({ x: s.cx + 0.6, z: s.cz + 0.8, r: 4.6 }))];
const segD = (x: number, z: number, a: P2, b: P2) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0; return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
/** distance to the edge of the nearest stone (negative = on the stones) */
export function stoneDist(x: number, z: number): number { let d = Infinity; for (const p of PATHS) for (let i = 0; i + 1 < p.pts.length; i++) d = Math.min(d, segD(x, z, p.pts[i], p.pts[i + 1]) - p.w / 2); for (const p of PADS) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - p.r); return d; }

/** the seats (a plump patchwork cushion the Bati settles on): two in front of My Balloon, one in the shade under every oshi balloon, clear of its stair and door */
export const SEAT_R = 1.5;
export const SEATS: readonly { id: string; site: string; x: number; z: number }[] = [{ id: 'seat-my-l', site: 'my', x: -5.2, z: 13.4 }, { id: 'seat-my-r', site: 'my', x: 5.2, z: 13.4 }, ...OSHI_SITES.map((s) => ({ id: `seat-${s.id}`, site: s.id, x: s.cx - 0.9, z: s.cz + 0.9 }))];
/** the rocket stands here: free stones of the ring path, left of the start */
export const ROCKET = { x: -8.6, z: 18.6 } as const;
export type CardKind = 'cloudWide' | 'cloudTall' | 'cloudPuff' | 'cloudFlat' | 'islet' | 'plinth' | 'pots' | 'bush';
export type Card = { kind: CardKind; x: number; z: number; w: number; /** sink into the ground (fraction of the height) */ sink?: number; flip?: boolean };
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** the hand-placed frame of the start view (goal painting G2) + a seeded scatter that keeps the stones and the landing places free */
export function cards(o: { bushes: number; clouds: number }): Card[] {
  const c: Card[] = []; const two = (kind: CardKind, x: number, z: number, w: number, sink = 0.06) => { c.push({ kind, x, z, w, sink }); c.push({ kind, x: -x - 0.5, z: z + 0.7, w: w * 0.94, sink, flip: true }); };
  // foot of My Balloon: low flowers, the planet's edge stays free beside it; then both sides of the path down to the lower corners of the picture
  two('bush', 5.6, 10.6, 1.3); two('bush', 4.1, 14.6, 1.5); two('bush', 3.7, 18.8, 2.1); two('bush', 3.6, 21.8, 2.1); two('bush', 3, 23.6, 1.7);
  two('cloudPuff', 7.3, 16.6, 2.6, 0.3); two('cloudPuff', 5.6, 19.6, 2.6, 0.28); two('cloudPuff', 4.7, 22.4, 2.5, 0.25); c.push({ kind: 'cloudPuff', x: 2.95, z: 25.7, w: 2.5, sink: 0.1 }, { kind: 'cloudPuff', x: -2.95, z: 25.9, w: 2.5, sink: 0.1, flip: true }); two('cloudWide', 9.6, 19.4, 6, 0.25);
  for (const [x, z, w] of [[2.25, 24.2, 1.35], [-2.3, 22.6, 1.3], [2.3, 21.6, 1.25], [-2.25, 24.6, 1.4], [-2.4, 19.6, 1.3], [2.45, 18.3, 1.3], [-2.6, 16.2, 1.35], [2.7, 15.2, 1.35]] as const) c.push({ kind: 'bush', x, z, w, sink: 0.08, flip: x < 0 });
  c.push({ kind: 'plinth', x: -4.2, z: 20.3, w: 1.9 }, { kind: 'plinth', x: 4.2, z: 19, w: 1.9, flip: true }, { kind: 'pots', x: -3.7, z: 17.6, w: 1.3 }, { kind: 'pots', x: 3.8, z: 16.4, w: 1.2, flip: true });
  for (const [i, s] of OSHI_SITES.entries()) c.push({ kind: 'plinth', x: s.cx - 4.4, z: s.cz + 3.2, w: 2.9, flip: i % 2 > 0 }, { kind: 'pots', x: s.cx + 5.2, z: s.cz + 1.6, w: 2.1 }, { kind: 'bush', x: s.cx - 4.8, z: s.cz - 2.6, w: 4, sink: 0.06 }, { kind: 'bush', x: s.cx + 4.6, z: s.cz - 2.8, w: 3.6, sink: 0.06, flip: true }, { kind: 'cloudWide', x: s.cx * 1.24, z: (s.cz < 0 ? s.cz * 1.24 : s.cz - 7) - 1, w: 9, sink: 0.2 });
  // round every landing place: a hedge of flowers behind it and at its sides, low ones at the edge of the stones; the front stays free for the camera
  for (const [i, s] of OSHI_SITES.entries()) { [[-6.3, -0.4, 3], [-5.6, -4.4, 3.4], [-2.6, -5.9, 3], [0.7, -6.4, 3.4], [3.6, -5.6, 2.9], [6.4, -3.4, 3.3], [7, 0.2, 2.8], [-6.6, 3.4, 1.8], [7.1, 3.5, 1.7], [-5.4, 5.3, 1.2], [6.1, 5.2, 1.2]].forEach(([x, z, w], k) => { const px = s.cx + x, pz = s.cz + z; if (Math.hypot(px, pz) > MY.body + 3 && stoneDist(px, pz) > 0.1) c.push({ kind: (k + i) % 5 === 4 ? 'pots' : 'bush', x: px, z: pz, w: (k + i) % 5 === 4 ? w * 0.72 : w, sink: 0.06, flip: (k + i) % 2 > 0 }); }); }
  const r = rng(11); const edge = (x: number, z: number) => Math.abs(x) > 6.5 && Math.abs(x) < 18 && z > -4 && z < 11; // beside My Balloon the round edge of the planet must show: only low flowers, no clouds
  const free = (x: number, z: number, m: number) => stoneDist(x, z) > m && Math.hypot(x, z) > MY.body + 3 && !OSHI_SITES.some((s) => Math.abs(x - s.cx) < 5.5 && z > s.cz + 3.6 && z < s.cz + 18) && !c.some((q) => Math.hypot(q.x - x, q.z - z) < 2.3);
  let n = 0; for (let g = 0; n < o.bushes && g < o.bushes * 40; g++) { const a = r() * Math.PI * 2, d = 12 + r() * 40, x = Math.sin(a) * d, z = Math.cos(a) * d, w = edge(x, z) ? 1.2 + r() * 0.9 : 2.8 + r() * 2.8; if (!free(x, z, w * 0.42 + 0.1)) continue; c.push({ kind: r() < 0.84 ? 'bush' : r() < 0.5 ? 'pots' : 'plinth', x, z, w: w * (r() < 0.2 ? 1.25 : 1), sink: 0.06, flip: r() < 0.5 }); n++; }
  n = 0; for (let g = 0; n < o.clouds && g < o.clouds * 40; g++) { const a = r() * Math.PI * 2, d = 32 + Math.sqrt(r()) * 44, x = Math.sin(a) * d, z = Math.cos(a) * d, w = 6 + r() * 7; if (!free(x, z, w * 0.42)) continue; if (edge(x, z) || (Math.abs(x) < 8 && z > 24)) continue; c.push({ kind: (['cloudWide', 'cloudPuff', 'cloudTall'] as const)[Math.floor(r() * 3)], x, z, w, sink: 0.22, flip: r() < 0.5 }); n++; }
  return c.filter((k) => Math.hypot(k.x - ROCKET.x, k.z - ROCKET.z) > 2.4 + k.w * 0.3 && !SEATS.some((s) => Math.abs(k.x - s.x) < SEAT_R + k.w * 0.35 && k.z > s.z - 0.8 && k.z < s.z + 2.6)); // nothing stands on or right before a seat
}
/** rope fences along the start path and behind the northern landing places (in the south they would stand between the camera and the balloon): runs of posts (a rope hangs between neighbours of one run) */
export const FENCES: readonly (readonly P2[])[] = [
  ...[1, -1].map((s) => [[s * 3.5, 14], [s * 2.9, 17], [s * 2.65, 20.2], [s * 2.6, 23.6]] as P2[]),
  ...OSHI_SITES.filter((s) => s.cz < 0).map((s) => { const a0 = Math.atan2(s.cx, s.cz) - 0.15; return [0, 1, 2].map((k) => { const a = a0 + k * 0.15; return [Math.sin(a) * (OSHI.ringR + 6.5), Math.cos(a) * (OSHI.ringR + 6.5)] as P2; }); }),
];
/** mooring ropes of My Balloon: azimuth (0 = the door side), height on the body as a fraction of the full height, the stake's radius */
export const MOORINGS: readonly { az: number; y: number; r: number }[] = [{ az: 0.86, y: 0.16, r: 9.9 }, { az: 1.22, y: 0.4, r: 11.2 }, { az: 2.3, y: 0.38, r: 12 }, { az: -0.86, y: 0.16, r: 9.9 }, { az: -1.22, y: 0.4, r: 11.2 }, { az: -2.3, y: 0.38, r: 12 }];
/** where the works of the last 88 h float round the oshi balloon that is being visited (from the landing place: x, height over the ground, z): beside the house and the balloon, never in front of the door, the shelf or the stair, and clear of the pouch and the map in the upper corners */
export const FLOATS: readonly (readonly [number, number, number])[] = [[-3.4, 6, 0.9], [3.7, 7.2, 1.2], [-2.9, 9.8, 2]];
/** the part of an oshi house nobody may cover: half width and top of the door wall over the ground */
export const DOOR_KEEP = { half: 2.4, top: 6.6 } as const;
