/**
 * Fish schools for the sea skin: classic boids (cohesion, alignment, separation) toward a wandering school point, pure maths
 * (no three.js) so it is unit-tested. Idea and the three rules from deadronos/vibe-aquarium-sim (MIT, src/sim); the code is ours and the
 * fish are our own paintings. A school that is left far behind re-homes AHEAD of the swimmer, so there is always one to swim past.
 */
export type Fish = { x: number; y: number; z: number; vx: number; vy: number; vz: number; school: number; kind: number };
export type School = { hx: number; hy: number; hz: number; t: number; spin: number; r: number };
export type Fleet = { fish: Fish[]; schools: School[]; seed: number };

const rnd = (s: number) => {
  const x = Math.sin(s * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function makeFleet(nSchools: number, perSchool: number, around: { x: number; z: number }, yBand: [number, number], seed = 1): Fleet {
  const schools: School[] = [];
  const fish: Fish[] = [];
  for (let s = 0; s < nSchools; s++) {
    const a = (s / nSchools) * Math.PI * 2 + rnd(seed + s);
    const d = 30 + rnd(seed + s * 3) * 60;
    const sc: School = { hx: around.x + Math.cos(a) * d, hy: yBand[0] + rnd(seed + s * 7) * (yBand[1] - yBand[0]), hz: around.z + Math.sin(a) * d, t: rnd(seed + s * 11) * 6, spin: 0.12 + rnd(seed + s * 13) * 0.12, r: 12 + rnd(seed + s * 5) * 10 };
    schools.push(sc);
    for (let k = 0; k < perSchool; k++) fish.push({ x: sc.hx + (rnd(seed + s * 100 + k) - 0.5) * 8, y: sc.hy + (rnd(seed + s * 200 + k) - 0.5) * 4, z: sc.hz + (rnd(seed + s * 300 + k) - 0.5) * 8, vx: 0, vy: 0, vz: 0, school: s, kind: s % 2 });
  }
  return { fish, schools, seed };
}

/** where the school's lead point is now: a slow loop round its home (the fish chase it) */
export function leadPoint(s: School, out: { x: number; y: number; z: number }) {
  out.x = s.hx + Math.cos(s.t * s.spin * 6.28) * s.r;
  out.z = s.hz + Math.sin(s.t * s.spin * 6.28) * s.r;
  out.y = s.hy + Math.sin(s.t * 0.4) * 2.5;
  return out;
}

const lead = { x: 0, y: 0, z: 0 };
/** advance the fleet dt seconds; `swimmer` is the player (schools too far behind re-home ahead; fish keep a little clear of the swimmer) */
export function stepFleet(f: Fleet, dt: number, swimmer: { x: number; z: number; yaw: number }, yBand: [number, number], speed = 3.2) {
  const per = new Map<number, { x: number; y: number; z: number; vx: number; vy: number; vz: number; n: number }>();
  for (const q of f.fish) {
    const c = per.get(q.school) ?? { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, n: 0 };
    c.x += q.x; c.y += q.y; c.z += q.z; c.vx += q.vx; c.vy += q.vy; c.vz += q.vz; c.n++;
    per.set(q.school, c);
  }
  f.schools.forEach((s, i) => {
    s.t += dt;
    if ((s.hx - swimmer.x) ** 2 + (s.hz - swimmer.z) ** 2 > 140 * 140) {
      const ang = swimmer.yaw + (rnd(f.seed + i * 17 + Math.floor(s.t)) - 0.5) * 1.6;
      const d = 80 + rnd(f.seed + i * 19 + Math.floor(s.t)) * 40;
      s.hx = swimmer.x - Math.sin(ang) * d;
      s.hz = swimmer.z - Math.cos(ang) * d;
      s.hy = yBand[0] + rnd(f.seed + i * 23 + Math.floor(s.t)) * (yBand[1] - yBand[0]);
      // carry the fish along (they swim in from behind the haze; the leap is out of sight at this distance)
      for (const q of f.fish) if (q.school === i) (q.x = s.hx + (rnd(q.x * 7.1 + i) - 0.5) * 8), (q.z = s.hz + (rnd(q.z * 3.3 + i) - 0.5) * 8), (q.y = s.hy);
    }
  });
  for (const q of f.fish) {
    const c = per.get(q.school)!;
    const n = Math.max(1, c.n - 1);
    const s = f.schools[q.school];
    leadPoint(s, lead);
    // cohesion toward the others' centre, alignment with their heading, the school's lead point as the goal
    let ax = ((c.x - q.x) / n - q.x) * 0.5 + (lead.x - q.x) * 0.35;
    let ay = ((c.y - q.y) / n - q.y) * 0.5 + (lead.y - q.y) * 0.35;
    let az = ((c.z - q.z) / n - q.z) * 0.5 + (lead.z - q.z) * 0.35;
    ax += ((c.vx - q.vx) / n - q.vx) * 0.8;
    ay += ((c.vy - q.vy) / n - q.vy) * 0.8;
    az += ((c.vz - q.vz) / n - q.vz) * 0.8;
    // separation from close neighbours
    for (const o of f.fish) {
      if (o === q || o.school !== q.school) continue;
      const dx = q.x - o.x, dy = q.y - o.y, dz = q.z - o.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 2.6 && d2 > 1e-4) {
        const k = (2.6 - d2) / Math.sqrt(d2);
        ax += dx * k * 1.6; ay += dy * k * 1.6; az += dz * k * 1.6;
      }
    }
    // keep out of the swimmer's way (a school opens round the sub)
    const sx = q.x - swimmer.x, sz = q.z - swimmer.z;
    const sd2 = sx * sx + sz * sz;
    if (sd2 < 36 && sd2 > 1e-4) { const k = (36 - sd2) / Math.sqrt(sd2) * 0.12; ax += sx * k; az += sz * k; }
    q.vx += ax * dt; q.vy += ay * dt * 0.5; q.vz += az * dt;
    const sp = Math.hypot(q.vx, q.vy, q.vz) || 1e-3;
    const want = speed * (0.85 + 0.3 * rnd(q.x * 0.1 + q.kind));
    const k = Math.min(1, want / sp);
    q.vx *= sp > want ? k : 1; q.vy *= sp > want ? k : 1; q.vz *= sp > want ? k : 1;
    if (sp < speed * 0.4) { q.vx += (lead.x - q.x) * 0.02; q.vz += (lead.z - q.z) * 0.02; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    q.y = Math.min(yBand[1], Math.max(yBand[0], q.y));
  }
}
