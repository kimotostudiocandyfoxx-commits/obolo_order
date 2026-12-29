import { enterTap, type EnterState, type EnterOut, enterStep, type EnterGeo, type Enter2 } from '@/lib/moon3d/rocket';

/**
 * ARRIVAL (TEMPLE-START.md section 19): a traveller coming from another planet reaches the Earth Temple. The rocket LANDS on the dais (a slow drop with the flame lit, then a puff), the back door opens, the animal walks out onto the dais,
 * the door closes, then control is given (tap-to-walk). Pure: the landing curve and the sequence over the Moon's own way-out machine (`enterStep` from `openingOut`). `?arrive=1` previews it; `?arrive=1&land=0` = the rocket is
 * already there (only the door and the walk out). Tested in arrival.test.ts.
 */
export const LAND_S = 1.9, LAND_H = 16, SETTLE_S = 0.35;
export type ArrivalStage = 'land' | 'settle' | 'out' | 'done';
export type ArrivalState = { stage: ArrivalStage; t: number; enter: EnterState };
export const newArrival = (land = true): ArrivalState => ({ stage: land ? 'land' : 'out', t: 0, enter: enterTap({ stage: 'inside', t: 0 }) });
const c01 = (x: number) => Math.min(1, Math.max(0, x));
/** how high the rocket is above its dais while landing: an ease-out (fast, then gently down) */
export const landHeight = (t: number) => LAND_H * Math.pow(1 - c01(t / LAND_S), 3);
export const landFlame = (t: number) => (t >= LAND_S ? 0 : 0.35 + 0.5 * (1 - c01(t / LAND_S)));
export type ArrivalOut = { s: ArrivalState; /** the rocket's offset above its dais (0 once landed) and flame */ rise: number; flame: number; /** a puff of cloud at the pad (once, at touch-down) */ puff: boolean; /** the way-out machine's output while out (steer / door / hide...) */ out: EnterOut | null; done: boolean };
export function stepArrival(s: ArrivalState, dt: number, hero: Enter2, g: EnterGeo, doorK: number): ArrivalOut {
  const t = s.t + dt;
  if (s.stage === 'land') {
    if (t >= LAND_S) return { s: { ...s, stage: 'settle', t: 0 }, rise: 0, flame: 0, puff: true, out: null, done: false };
    return { s: { ...s, t }, rise: landHeight(t), flame: landFlame(t), puff: false, out: null, done: false };
  }
  if (s.stage === 'settle') return t >= SETTLE_S ? { s: { ...s, stage: 'out', t: 0 }, rise: 0, flame: 0, puff: false, out: null, done: false } : { s: { ...s, t }, rise: 0, flame: 0, puff: false, out: null, done: false };
  if (s.stage === 'out') {
    const eo = enterStep(s.enter, dt, hero, g, doorK);
    const finished = eo.s.stage === 'idle';
    return { s: { stage: finished ? 'done' : 'out', t, enter: eo.s }, rise: 0, flame: 0, puff: false, out: eo, done: finished };
  }
  return { s, rise: 0, flame: 0, puff: false, out: null, done: true };
}
