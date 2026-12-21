/**
 * The walk / run GAIT of the standing Moon body, as pure maths shared by the kit's shader pose (components via lib/trip3d/moonWalk.ts), the hero / friend speed tables
 * (lib/moon3d/steer.ts) and the tests. Owner 12/21 (iPad): the run was too fast and the legs did not match the ground speed (feet sliding).
 *
 * The legs are rigid about the hip pivot (HIP_Y above the boots): the swing angle is  theta = amp * LEG_A(run) * lw(phase)  (lw in -1..1), the boot is HIP_Y below the hip,
 * so it travels fore-aft by  HIP_Y * sin(theta).  One full cycle (two steps) therefore moves a planted boot back by  4 * HIP_Y * sin(amp * LEG_A)  figure units:
 * that is the STRIDE the body must travel per cycle for the planted boot to stay put on the ground. Cadence (cycles / s) = ground speed / stride, nothing else.
 * The leg wave `lw` is a SMOOTHED TRIANGLE (mostly linear in time) instead of a sine: a planted boot then slides back at an almost constant speed (a sine makes it
 * rush in the middle of the step and crawl at the ends: visible foot sliding at any single speed).
 */
export const HIP_Y = 0.24;
/** leg swing amplitude (rad): walk (0.76 = 43.5 deg each way), and what a full run adds (1.01 = 58 deg). R139 (owner: slower limbs, faster travel): the swing was 0.5 / 0.85; bigger swing = longer strides, so the same ground speed needs fewer cycles per second. The hip pivot is only 0.24 figure units above the boots, so stride <= 4 * 0.24 = 0.96 is the hard ceiling of a rigid leg */
export const LEG_A0 = 0.76, LEG_A1 = 0.25;
/** R140 (owner: still a bit faster): the body travels SLIP_K x the planted stride per cycle, i.e. the planted boot is allowed to slide back a little (mean 6 %, with the wave's own ripple about 13 % rms in all) so the ground speed rises without more cycles per second or a swing past 44 / 58 degrees */
export const SLIP_K = 1.06;
export const legAmpOf = (run: number) => LEG_A0 + LEG_A1 * run;
/** how triangular the leg wave is (0 = the old sine, 1 = a pure triangle) */
export const LEG_TRI = 0.86;
/** the leg wave: -1..1, phase in rad. Increasing on (-pi/2, pi/2): the boot swings FORWARD (off the ground), decreasing on (pi/2, 3pi/2): planted, sliding back */
export const legWave = (ph: number): number => (1 - LEG_TRI) * Math.sin(ph) + LEG_TRI * (2 / Math.PI) * Math.asin(Math.sin(ph));
/** the stride (figure units per full cycle) at a pose amplitude amp (0..1) and run blend (0..1) */
export const strideFig = (amp: number, run: number) => 4 * HIP_Y * Math.sin(Math.min(1.4, amp * legAmpOf(run)));
/** the amplitude that gives exactly `stride` (figure units) per cycle at run (inverse of strideFig; clamped to 0..1) */
export const ampForStride = (stride: number, run: number) => Math.min(1, Math.max(0, Math.asin(Math.min(1, stride / (4 * HIP_Y))) / legAmpOf(run)));

/** gait limits: below MIN_HZ the legs take SHORTER steps (smaller amplitude) instead of crawling; MAX_HZ caps the cadence */
export const GAIT = { minHz: 1.5, maxHz: 3.2, ampFloor: 0.2 } as const;
/**
 * The gait for a ground speed (figure units / s): the cadence and the pose amplitude target.
 * Fast enough: full amplitude, cadence = speed / stride. Slow (a friend's stroll): the cadence stays at MIN_HZ and the stride shrinks (amplitude) so the boots still do not slide.
 */
export function gaitFor(speedFig: number, run: number): { hz: number; amp: number } {
  const full = strideFig(1, run) * SLIP_K;
  const hz0 = speedFig / full;
  if (hz0 >= GAIT.minHz) return { hz: Math.min(GAIT.maxHz, hz0), amp: 1 };
  const amp = Math.max(GAIT.ampFloor, ampForStride(speedFig / GAIT.minHz / SLIP_K, run));
  return { hz: Math.max(0.2, speedFig / Math.max(1e-4, strideFig(amp, run) * SLIP_K)), amp };
}
/** the cadence (cycles / s) for the CURRENT pose amplitude (the smoothed one): ground speed over the stride that amplitude gives */
export const cadenceFor = (speedFig: number, amp: number, run: number) => Math.min(GAIT.maxHz + 0.6, speedFig / Math.max(0.05, strideFig(Math.max(amp, GAIT.ampFloor), run) * SLIP_K));

/** the leg's swing angle (rad) at phase ph: chosen so the boot's FORE-AFT position is  HIP_Y * sin(amp * LEG_A) * lw  (linear in the wave: a triangle gives a constant ground speed) */
export const legAngle = (ph: number, amp: number, run: number) => Math.asin(Math.max(-1, Math.min(1, Math.sin(Math.min(1.4, amp * legAmpOf(run))) * legWave(ph))));
/** how high the swinging boot lifts at mid-swing (figure units) */
export const liftOf = (amp: number, run: number) => amp * (0.022 + 0.03 * run);
/**
 * a boot's position in the body frame (figure units) at phase ph for the LEFT leg (the right one is ph + pi): z forward, y up; mirrors the vertex shader. The rigid leg's
 * arc (the boot would rise as the leg swings about the hip) is cancelled in the shader, so a planted boot stays ON the ground: y is only the swing lift.
 */
export function bootAt(ph: number, amp: number, run: number, side: 1 | -1 = 1): { z: number; y: number } {
  const q = side === 1 ? ph : ph + Math.PI;
  const th = legAngle(q, amp, run);
  return { z: HIP_Y * Math.sin(th), y: liftOf(amp, run) * Math.max(0, Math.cos(q)) };
}
/**
 * FOOT SLIDING: for a body moving at `speed` (figure units / s) with the gait this speed asks for, the planted boot's ground speed over one cycle:
 * rms and 95th percentile of |v_boot_ground| / speed while the boot is down (not lifted by more than `tol` figure units). 0 = a perfectly planted boot.
 */
export function slideAt(speedFig: number, run: number, steps = 720): { hz: number; amp: number; rms: number; peak: number; mean: number; planted: number } {
  const g = gaitFor(speedFig, run);
  const w = g.hz * Math.PI * 2, dph = (Math.PI * 2) / steps;
  let n = 0, s2 = 0, sm = 0;
  const abs: number[] = [];
  for (let i = 0; i < steps; i++) {
    if (i < steps * 0.04 || i > steps * 0.96) continue; // the turning points of the wave (the boot is just touching down / lifting off)
    const ph = i * dph, a = bootAt(ph, g.amp, run), b = bootAt(ph + dph, g.amp, run);
    const vz = speedFig + ((b.z - a.z) / dph) * w; // the boot's ground speed along the way of travel
    if (Math.cos(ph) > 0) continue; // only the backward (stance) half: the boot is planted
    n++; s2 += vz * vz; sm += vz; abs.push(Math.abs(vz));
  }
  return { hz: g.hz, amp: g.amp, rms: n ? Math.sqrt(s2 / n) / speedFig : 0, peak: (abs.sort((x, y) => x - y)[Math.floor(abs.length * 0.95)] ?? 0) / speedFig, mean: n ? sm / n / speedFig : 0, planted: n / steps };
}
