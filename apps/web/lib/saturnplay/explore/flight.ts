// Free flight in the sky (SATURN-EXPLORE-DESIGN 3.3): "turn then go" like Jupiter. The thumb drags a direction (a vector, world-fixed camera: screen up = north, -z); the flier first TURNS toward it (turn rate capped) and speeds up only as it faces that way;
// no vertical motion (fixed altitude). Autopilot (tap a course / a genre chip / the home token) flies to a point and stops there; touching the stick cancels it. Pure: update(dt).
export const FLIGHT = { speed: 24, accel: 16, turnRate: 2.4, autoSpeed: 30, arrive: 2.5, brake: 1.6 } as const;
export type Flight = { x: number; z: number; heading: number; speed: number; /** signed turn rate (rad/s) for the bank */ turn: number; auto: { x: number; z: number } | null; arrived: boolean };
export type Stick = { x: number; z: number } | null;
export const createFlight = (x = 0, z = 0, heading = Math.PI): Flight => ({ x, z, heading, speed: 0, turn: 0, auto: null, arrived: false });
const wrapPi = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const flyTo = (f: Flight, x: number, z: number) => { f.auto = { x, z }; f.arrived = false; };
export const cancelAuto = (f: Flight) => { f.auto = null; };
export function updateFlight(f: Flight, dt: number, stick: Stick, reduced = false): Flight {
  let want: number | null = null, target = 0; const prevH = f.heading;
  if (stick && Math.hypot(stick.x, stick.z) > 0.08) { f.auto = null; const m = Math.min(1, Math.hypot(stick.x, stick.z)); want = Math.atan2(stick.x, stick.z); target = m * FLIGHT.speed; }
  else if (f.auto) { const dx = f.auto.x - f.x, dz = f.auto.z - f.z, d = Math.hypot(dx, dz); if (d < FLIGHT.arrive) { f.auto = null; f.arrived = true; } else { want = Math.atan2(dx, dz); target = Math.min(FLIGHT.autoSpeed, d * FLIGHT.brake); } }
  if (want !== null) { const err = wrapPi(want - f.heading), step = FLIGHT.turnRate * (reduced ? 0.6 : 1) * dt; f.heading += Math.max(-step, Math.min(step, err)); target *= Math.pow(Math.max(0, Math.cos(wrapPi(want - f.heading))), 2); }
  f.speed += Math.max(-FLIGHT.accel * 1.5 * dt, Math.min(FLIGHT.accel * dt, target - f.speed));
  f.x += Math.sin(f.heading) * f.speed * dt; f.z += Math.cos(f.heading) * f.speed * dt; f.turn = wrapPi(f.heading - prevH) / Math.max(1e-4, dt); return f;
}
