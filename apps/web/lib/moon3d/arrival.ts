import type { V3 } from './rocket';

/**
 * THE MOON ARRIVAL (owner 2026-12-29): the rocket that left the Earth Temple lands on the Moon plaza's own landing spot (the Moon rocket on its pad at the left of the sofa), the back door opens, the player's
 * animal walks out, the door closes and the player gets the plaza's controls. It is the launch (lib/moon3d/rocketLaunch.ts) played the other way round with the same visual language: the painted flame, the
 * squash, the base puffs, no glow and no bloom. Pure timeline + state machine here (tested); the play is components/moon3d/rocketPlay.ts (`arrive`), the figure is components/moon3d/arrivalFigure.ts.
 *
 *   hold    0 .. HOLD                    the rocket hangs in the sky above its pad (flame low), the camera looks up at it
 *   descend HOLD .. HOLD+DESC            it comes down tail first along the launch's own path, slowing down all the way (a soft landing), the camera follows and settles
 *   land    .. +LAND                     touchdown: the flame goes out, a squash and a settle, three cloud puffs at the base
 *   out     (until the entrance machine is idle again)   the door opens, the animal walks out to the stand spot, the door closes (lib/moon3d/rocket.ts enterStep: openingOut -> goOut -> closingOut)
 *   give    GIVE                         the hand-off: the plaza's hero takes the animal's place under a cloud puff, the controls are free
 *   done
 *
 * Reduced motion: no descent, the rocket is already on its pad; the door and the walk are the same, quick.
 */
export const ARR = { HOLD: 1.0, DESC: 4.2, LAND: 1.0, GIVE: 0.45, OUT_MAX: 25, U0: 0.36 } as const;
/** touchdown time (s) and the base puffs' times (touchdown, then a little after) */
export const TOUCH_AT = ARR.HOLD + ARR.DESC;
export const ARR_PUFFS = [TOUCH_AT, TOUCH_AT + 0.14, TOUCH_AT + 0.34] as const;
export const DESCENT_TOTAL = TOUCH_AT + ARR.LAND;

export type ArrPhase = 'descend' | 'land' | 'out' | 'give' | 'done';
export type ArrState = { phase: ArrPhase; t: number };
export type ArrEvent = 'touch' | 'out' | 'give' | 'done';

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const arrivalStart = (reduced = false): ArrState => (reduced ? { phase: 'land', t: DESCENT_TOTAL } : { phase: 'descend', t: 0 });
export const arrivalBusy = (s: ArrState | null): boolean => !!s && s.phase !== 'done';
/** the hero (the plaza's figure) stays hidden until the hand-off; the animal is the figure on screen before it */
export const arrivalHeroHidden = (s: ArrState | null): boolean => !!s && (s.phase === 'descend' || s.phase === 'land' || s.phase === 'out');

/**
 * One step of the machine. `entranceIdle` = the entrance machine (openingOut -> goOut -> closingOut) has come back to idle: the animal stands at the stand spot with the door shut. Returns the events that fired
 * this step in order; 'out' = start the door-open + walk-out, 'give' = swap the animal for the hero (puff), 'done' = controls are free.
 */
export function arrivalStep(s: ArrState, dt: number, o: { entranceIdle: boolean }): { s: ArrState; ev: ArrEvent[] } {
  const ev: ArrEvent[] = [];
  let { phase, t } = s; t += dt;
  if (phase === 'descend' && t >= TOUCH_AT) { ev.push('touch'); phase = 'land'; }
  if (phase === 'land' && t >= DESCENT_TOTAL) { phase = 'out'; t = 0; ev.push('out'); }
  else if (phase === 'out') {
    if (o.entranceIdle && t > 0.2) { phase = 'give'; t = 0; ev.push('give'); }
    else if (t >= ARR.OUT_MAX) { phase = 'give'; t = 0; ev.push('give'); } // never stuck
  } else if (phase === 'give' && t >= ARR.GIVE) { phase = 'done'; t = 0; ev.push('done'); }
  return { s: { phase, t }, ev };
}

export type DescentSample = {
  phase: 'descend' | 'land';
  /** progress along the launch path 0..U0 (0 = on the pad) */
  u: number;
  /** squash (+ = flat, - = tall), wobble tilt (rad), flame strength 0..1 */
  squash: number; wobble: number; flame: number;
  /** camera: the pull-back (1 = fully pulled back), the turn up toward the rocket (1 = full) */
  pull: number; follow: number;
};
/** the rocket's pose at time `t` of the descent (t from the start of the arrival; t >= DESCENT_TOTAL is the rest pose) */
export function descentSample(t: number): DescentSample {
  if (t < ARR.HOLD) return { phase: 'descend', u: ARR.U0, squash: 0, wobble: 0.02 * Math.sin(t * 9), flame: 0.45 + 0.1 * Math.sin(t * 13), pull: 1, follow: 1 };
  if (t < TOUCH_AT) {
    const s = (t - ARR.HOLD) / ARR.DESC;
    return {
      phase: 'descend', u: ARR.U0 * Math.pow(1 - s, 2.3),
      squash: -0.35 * (1 - sm(0, 0.5, s)) * Math.sin(Math.min(1, s * 4) * Math.PI * 0.5) + 0.15 * sm(0.9, 1, s), // a little stretched while it falls fast, braced at the end
      wobble: 0.02 * Math.sin(t * 9) * (1 - s), flame: 1 - 0.25 * sm(0.8, 1, s),
      pull: 1 - sm(0.05, 0.9, s), follow: 1 - sm(0.6, 1, s),
    };
  }
  const k = Math.min(1, (t - TOUCH_AT) / ARR.LAND);
  return { phase: 'land', u: 0, squash: 0.7 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (1 - k) * 1.2, wobble: 0.035 * Math.sin((t - TOUCH_AT) * 15) * (1 - k), flame: 0, pull: 0, follow: 0 };
}
/** the cloud puffs that are due: indexes of ARR_PUFFS in (from, to] */
export const puffsDue = (from: number, to: number): number[] => ARR_PUFFS.map((p, i) => (p > from && p <= to ? i : -1)).filter((i) => i >= 0);

/** the descent's sky point: the rocket comes from the direction of the planet it left (Earth); `dir` = unit direction from the camera (as the launch uses), `far` how far the end point is */
export const arrivalFarPoint = (cam: V3, dir: V3, far = 70): V3 => ({ x: cam.x + dir.x * far, y: cam.y + dir.y * far, z: cam.z + dir.z * far });

// ---- the hand-off flag (temple launch -> planet picker -> Moon) -------------------------------------------------------------------------------------------------------------------------------------
export const ARRIVE_KEY = 'moon.arrival';
export const ARRIVE_MAX_AGE_MS = 60_000;
export type ArrivalFlag = { from: string; at: number; /** the member's avatar (animal x colour x look x robe), when the sender knows it: the planet that lands shows this animal walking out */ spec?: { animal: string; colour: string; look?: string | null; robe?: string | null } | null };
/** the Jupiter landing's own key (the Moon's rocket -> Jupiter): the Moon sets it just before it navigates to /jupiter */
export const ARRIVE_JUPITER_KEY = 'jupiter.arrival';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** the sender (the Earth Temple's planet picker) leaves the flag just before it navigates to the Moon */
export function arrivalArm(store: Store, from: string, now = Date.now(), key = ARRIVE_KEY, spec: ArrivalFlag['spec'] = null): void {
  try { store.setItem(key, JSON.stringify({ from, at: now, ...(spec ? { spec } : {}) } satisfies ArrivalFlag)); } catch { /* storage unavailable: the Moon starts as usual */ }
}
/** the Moon reads it ONCE (removed at once); a stale (> 60 s) or malformed flag is ignored */
export function arrivalTake(store: Store, now = Date.now(), key = ARRIVE_KEY): ArrivalFlag | null {
  try {
    const raw = store.getItem(key); if (raw == null) return null;
    store.removeItem(key);
    const f = JSON.parse(raw) as Partial<ArrivalFlag>;
    if (typeof f.from !== 'string' || typeof f.at !== 'number' || !Number.isFinite(f.at) || now - f.at > ARRIVE_MAX_AGE_MS || now < f.at - 5000) return null;
    const sp = f.spec; const spec = sp && typeof sp.animal === 'string' && typeof sp.colour === 'string' ? { animal: sp.animal, colour: sp.colour, look: typeof sp.look === 'string' ? sp.look : null, robe: typeof sp.robe === 'string' ? sp.robe : null } : null;
    return { from: f.from, at: f.at, ...(spec ? { spec } : {}) };
  } catch { return null; }
}
/** ?arrival=1 (the lab / QA) or the flag; `arrival=0` always off */
export const arrivalWanted = (q: string | null, flag: ArrivalFlag | null): boolean => (q === '0' ? false : q === '1' || flag != null);
/** React's dev double-mount (and a world that is rebuilt) reads the flag twice: the second read within 8 s gets the first one's answer */
let lastTaken: { flag: ArrivalFlag | null; at: number; key: string } | null = null;
export function arrivalTakeOnce(store: Store, now = Date.now(), key = ARRIVE_KEY): ArrivalFlag | null {
  if (lastTaken && lastTaken.key === key && now - lastTaken.at < 8000) return lastTaken.flag;
  const flag = arrivalTake(store, now, key); if (flag) lastTaken = { flag, at: now, key };
  return flag;
}
