/**
 * The monorail of My Mars (goal painting marsR4): one closed, rounded loop on pillars OUTSIDE the ring of theatres, so that it never crosses in front of one. Pure: positions, headings and pillar places come from here; components/marsplay/rail.ts draws it. It never blocks the visitor (the pillars stand
 * outside the theatres and off the start lane) and the train only glides by.
 */
export const RAIL = { cx: 0, cz: 13, rx: 39.5, rz: 52, /** superellipse power: a loop with rounded corners */ n: 2.5, /** top of the beam */ y: 7.4, pillarGap: 10.5, speed: 5, carLength: 5.6, carGap: 0.18, cars: 3, trains: 2 } as const;
export type RailPoint = { x: number; z: number };
const at = (t: number): RailPoint => { const c = Math.cos(t), s = Math.sin(t), e = 2 / RAIL.n; return { x: RAIL.cx + RAIL.rx * Math.sign(s) * Math.abs(s) ** e, z: RAIL.cz - RAIL.rz * Math.sign(c) * Math.abs(c) ** e }; };
const N = 720; const PTS: RailPoint[] = Array.from({ length: N + 1 }, (_, i) => at((i / N) * Math.PI * 2)); const CUM: number[] = [0]; for (let i = 1; i <= N; i++) CUM.push(CUM[i - 1] + Math.hypot(PTS[i].x - PTS[i - 1].x, PTS[i].z - PTS[i - 1].z));
export const RAIL_LENGTH = CUM[N];
/** the point `s` units along the loop (wraps round; 0 = the north, going east) */
export function railAt(s: number): RailPoint { const d = ((s % RAIL_LENGTH) + RAIL_LENGTH) % RAIL_LENGTH; let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (CUM[m] <= d) lo = m; else hi = m; } const k = (d - CUM[lo]) / Math.max(1e-9, CUM[hi] - CUM[lo]); return { x: PTS[lo].x + (PTS[hi].x - PTS[lo].x) * k, z: PTS[lo].z + (PTS[hi].z - PTS[lo].z) * k }; }
/** a car that is `len` long with its middle at `s` rides on two points of the rail: its middle and its heading (yaw, 0 = +z) */
export function carAt(s: number, len: number): { x: number; z: number; yaw: number } { const a = railAt(s - len * 0.36), b = railAt(s + len * 0.36); return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(b.x - a.x, b.z - a.z) }; }
/** pillar places, evenly along the loop; none stands on the start lane */
export const pillars = (): RailPoint[] => { const n = Math.round(RAIL_LENGTH / RAIL.pillarGap); return Array.from({ length: n }, (_, i) => railAt(((i + 0.5) / n) * RAIL_LENGTH)).filter((p) => Math.abs(p.x) > 3 || p.z < 0); };
/** where the train is at time t (the front car's middle) */
export const trainAt = (t: number): number => 4 + t * RAIL.speed;
