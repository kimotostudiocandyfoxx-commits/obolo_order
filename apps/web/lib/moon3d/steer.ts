import { HERO_H, SPEED } from './feel';

/**
 * Two speeds for the walking hero (owner 12/20): Jupiter's drag steering (dead zone 14 px, full speed at 110 px: feel.ts TAP) is split in two zones round the hero's screen
 * point. While the finger is NEAR the hero (inside the inner disc) the hero WALKS; pushed out into the outer band it RUNS, at Jupiter's own speed. The two are blended
 * with a short ease (no jerk); the walk cycle rate and the lean follow the speed. All pure (tested); the world applies them through Jupiter's own speedMul.
 *
 * Numbers: Jupiter's SPEED is 7.5 units/s for a 2.9 unit hero = 2.59 hero heights per second. WALK = 0.55 of that in figure heights per second (1.42 heights/s), RUN = Jupiter's
 * absolute 7.5 units/s (for the 1.8-scaled Moon figure, 3.6 units tall: 2.06 heights/s).
 * Owner 12/20 (iPad): running felt slow -> the Moon hero's RUN is RUN_SPEED_J = 10 units/s (2.78 heights/s); WALK is unchanged. There is NO steering ring UI (owner: the two round lines were confusing):
 * the zones are invisible, only the speed tells.
 */
export const STEER = {
  /** the walk disc: finger inside walkEnd walks; between runFrom and runFull the walk blends into the run; past runFull it runs. px from the hero's screen point */
  dead: 14, walkEnd: 84, runFull: 118,
  /** ease of the walk <-> run blend (1 / s) */
  blendRate: 8,
} as const;
/** walk speed as a fraction of Jupiter's in hero heights per second */
export const WALK_FRAC = 0.55;
/** the Moon hero's run speed, Jupiter units per second (Jupiter's own SPEED is 7.5; the Moon-sized figure runs 1.33x of it) */
export const RUN_SPEED_J = 10;
/** Jupiter units per second */
export const runSpeedJ = () => RUN_SPEED_J;
export const walkSpeedJ = (heroHJ: number) => WALK_FRAC * (SPEED / HERO_H) * heroHJ;
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0 = walk .. 1 = run for a finger l px from the hero */
export const runTarget = (l: number) => smooth(STEER.walkEnd, STEER.runFull, l);
/** the stick amount (Jupiter's inp.amt, 0.35..1) inside the walk disc: a gentle ramp from the dead zone, so a light touch is a slow walk; 1 once running */
export const walkAmt = (l: number) => Math.min(1, 0.55 + 0.45 * Math.min(1, Math.max(0, (l - STEER.dead) / (STEER.walkEnd - STEER.dead))));
/** the speed (units/s) for a blend 0..1 */
export const speedAt = (blend: number, heroHJ: number) => walkSpeedJ(heroHJ) + (runSpeedJ() - walkSpeedJ(heroHJ)) * blend;
/** eased blend toward a target */
export const stepBlend = (cur: number, target: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-STEER.blendRate * dt));
/** how fast the walk cycle plays at a ground speed (units/s): 1 at walking speed, faster running; clamped */
export const cycleRate = (speedJ: number, heroHJ: number) => Math.min(2.2, Math.max(0.5, speedJ / walkSpeedJ(heroHJ)));
/** the forward lean (rad) of a running body: 0 walking, full at the run */
export const runLean = (speedJ: number, heroHJ: number) => 0.16 * smooth(walkSpeedJ(heroHJ), runSpeedJ(), speedJ);
