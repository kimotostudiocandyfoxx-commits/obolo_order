import { HERO_H, SPEED } from './feel';
import { SLIP_K, strideFig } from '@/lib/trip3d/gait';

/**
 * Two speeds for the walking hero (owner 12/20): Jupiter's drag steering (dead zone 14 px, full speed at 110 px: feel.ts TAP) is split in two zones round the hero's screen
 * point. While the finger is NEAR the hero (inside the inner disc) the hero WALKS; pushed out into the outer band it RUNS. The two are blended with a short ease (no jerk); the walk
 * cycle rate and the lean follow the speed. All pure (tested); the world applies them through Jupiter's own speedMul.
 *
 * SPEEDS FROM THE BODY (owner 12/21, iPad: the run was too fast and the feet slid): a speed is no longer a free number, it is  cadence x stride x figure scale.
 * The stride is the one the standing body's legs make (lib/trip3d/gait.ts: 4 * hipY * sin(leg swing) = 0.460 figure units per cycle walking, 0.721 running), the figure scale is
 * hero height / body height (the default hero, fscale 1.8, is 3.51 units tall = 4.5 units per figure unit), and the cadence is a natural one for each gait:
 *   walk  1.6 cycles/s x 0.656 x 1.06 x 4.5 = 5.0 units/s  (R139 4.3, R137 3.4, R136 4.55)
 *   run   2.0 cycles/s x 0.812 x 1.06 x 4.5 = 7.7 units/s   (R139 6.65, R137 6.2, R136 7.46, 10 before that; Jupiter's own is 7.5)
 * A boot planted by that stride does not slide (gait.test.ts measures it: the ground speed of a planted boot stays within about 12 % of the body speed).
 * There is NO steering ring UI (owner: the two round lines were confusing): the zones are invisible, only the speed tells.
 */
export const STEER = {
  /** the walk disc: finger inside walkEnd walks; between runFrom and runFull the walk blends into the run; past runFull it runs. px from the hero's screen point */
  dead: 14, walkEnd: 84, runFull: 118,
  /** ease of the walk <-> run blend (1 / s) */
  blendRate: 8,
} as const;
/** the cadences (cycles / s) of the two gaits: a chibi's quick, light steps */
/** THE TWO KNOBS (owner 12/21, 2nd round: still too fast): change only these; every speed, the gait cadence and the friends' stroll follow. walk 1.6 -> 5.0 units/s, run 2.0 -> 7.7 units/s for the default hero (R140; R139 was 4.3 / 6.7, R137 3.4 / 6.2, R136 4.55 / 7.46; the strides are long and the planted boot slips about 6 %, see gait.ts) */
export const WALK_HZ = 1.6, RUN_HZ = 2.0;
/** the standing body's height in figure units (lib/trip3d/moonWalk.ts WALK.height) */
export const BODY_H_FIG = 0.78;
/** the default hero's height, Jupiter units (scale.ts scaleFor(1.8, 'walk').HERO_H_J = 0.78 x 2.5 x 1.8) */
export const HERO_REF_H_J = 3.51;
/** Jupiter units per figure unit for a hero of height heroHJ */
export const figScaleJ = (heroHJ: number) => heroHJ / BODY_H_FIG;
/** walk speed as a fraction of Jupiter's in hero heights per second (derived; kept for the tests / the README of the numbers) */
export const WALK_FRAC = (WALK_HZ * strideFig(1, 0) * SLIP_K * figScaleJ(HERO_REF_H_J)) / ((SPEED / HERO_H) * HERO_REF_H_J);
/** the speeds, Jupiter units per second, for the default hero */
export const WALK_SPEED_J = WALK_HZ * strideFig(1, 0) * SLIP_K * figScaleJ(HERO_REF_H_J);
export const RUN_SPEED_J = RUN_HZ * strideFig(1, 1) * SLIP_K * figScaleJ(HERO_REF_H_J);
/** Jupiter units per second (the stride follows the hero's size: a bigger hero takes longer steps at the same cadence) */
export const runSpeedJ = (heroHJ: number = HERO_REF_H_J) => RUN_HZ * strideFig(1, 1) * SLIP_K * figScaleJ(heroHJ);
export const walkSpeedJ = (heroHJ: number) => WALK_HZ * strideFig(1, 0) * SLIP_K * figScaleJ(heroHJ);
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0 = walk .. 1 = run for a finger l px from the hero */
export const runTarget = (l: number) => smooth(STEER.walkEnd, STEER.runFull, l);
/** the stick amount (Jupiter's inp.amt, 0.35..1) inside the walk disc: a gentle ramp from the dead zone, so a light touch is a slow walk; 1 once running */
export const walkAmt = (l: number) => Math.min(1, 0.55 + 0.45 * Math.min(1, Math.max(0, (l - STEER.dead) / (STEER.walkEnd - STEER.dead))));
/** the speed (units/s) for a blend 0..1 */
export const speedAt = (blend: number, heroHJ: number) => walkSpeedJ(heroHJ) + (runSpeedJ(heroHJ) - walkSpeedJ(heroHJ)) * blend;
/** eased blend toward a target */
export const stepBlend = (cur: number, target: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-STEER.blendRate * dt));
/** how fast the walk cycle plays at a ground speed (units/s): 1 at walking speed, faster running; clamped */
export const cycleRate = (speedJ: number, heroHJ: number) => Math.min(2.2, Math.max(0.5, speedJ / walkSpeedJ(heroHJ)));
/** the forward lean (rad) of a running body: 0 walking, full at the run */
export const runLean = (speedJ: number, heroHJ: number) => 0.16 * smooth(walkSpeedJ(heroHJ), runSpeedJ(heroHJ), speedJ);
