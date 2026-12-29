/**
 * THE DAIS SWAP (design/spec/moon-core/TEMPLE-START.md section 18): the round dais that holds the rocket and the fitting-room booth share ONE place, the hall's far end (the dais' spot).
 * Only one of them is up at a time. A swap = the floor opens round the dais (a ring, a gold lip), the thing that is up SINKS into the pit, then the other one RISES out of it, the floor closes.
 * Pure timeline + states (no three.js, no DOM): the world reads `swapLevels()` every frame; the host starts a swap with `startSwap()` and ticks it with `stepSwap()`. Tested in swap.test.ts.
 *
 *   rocket -> booth   open .30 | rocket sinks 1.0 | beat .05 | booth rises 1.0 | settle .20     (2.55 s)
 *   booth -> rocket   beat .10 | booth sinks 1.0 | beat .05 | rocket rises 1.0 | floor closes .30 (2.45 s)
 * Eases are smoothstep (no overshoot, no bounce, no glow). Only one of the two is ever drawn (the other is `visible = false`).
 */
export type SwapAt = 'rocket' | 'booth';
export type SwapState = { at: SwapAt; /** the target while a swap runs (null = idle) */ to: SwapAt | null; /** seconds since the swap started */ t: number };
export const newSwap = (at: SwapAt = 'rocket'): SwapState => ({ at, to: null, t: 0 });

/** where the swap is (the dais' centre in the hall) and the hole's radius: the dais (and the booth's deck) are round, the pit is a touch wider than both */
export const SWAP_AT = { x: 0, z: -9.7 } as const;
export const DECK_R = 4.17;
export const CUT_R = 4.22;
/** how far each sinks (world units): far enough that the top is below what the camera can see down the pit (it is hidden there, no pop) */
export const ROCKET_SINK = 9.0;
export const BOOTH_SINK = 10.6;
/** the pit's depth below the floor */
export const PIT_DEPTH = 11.5;
/** the hole's solid for walkers while a swap runs (a walker must never be in it): wider than the dais' own solid (r 4.25) */
export const HOLE_SOLID_R = 4.5;

const S = { open: 0.3, sink: 1.0, beat: 0.05, rise: 1.0, settle: 0.2, pre: 0.1, close: 0.3 } as const;
export const TO_BOOTH_S = S.open + S.sink + S.beat + S.rise + S.settle;
export const TO_ROCKET_S = S.pre + S.sink + S.beat + S.rise + S.close;
export const swapDuration = (to: SwapAt) => (to === 'booth' ? TO_BOOTH_S : TO_ROCKET_S);

const c01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sm = (x: number) => { const k = c01(x); return k * k * (3 - 2 * k); };
const seg = (t: number, a: number, d: number) => c01((t - a) / d);

export type SwapSolid = 'dais' | 'booth' | 'hole';
export type SwapLevels = {
  /** 0 = the floor is whole, 1 = the pit is open (scales the cut radius and the lip) */
  cut: number;
  /** the rocket + dais: offset (<= 0, world y) and whether it is drawn */
  rocketY: number; showRocket: boolean;
  /** the booth + deck: offset (<= 0) and whether it is drawn */
  boothY: number; showBooth: boolean;
  /** what the walkers must avoid now */
  solid: SwapSolid;
  /** 0..1 progress of the whole swap (1 when idle) */
  k: number;
};

/** the levels of a state (pure; the one place that says what is up, where, and what blocks the walkers) */
export function swapLevels(s: SwapState): SwapLevels {
  if (!s.to) {
    return s.at === 'rocket'
      ? { cut: 0, rocketY: 0, showRocket: true, boothY: -BOOTH_SINK, showBooth: false, solid: 'dais', k: 1 }
      : { cut: 1, rocketY: -ROCKET_SINK, showRocket: false, boothY: 0, showBooth: true, solid: 'booth', k: 1 };
  }
  const t = s.t, total = swapDuration(s.to);
  if (s.to === 'booth') {
    const tSink = S.open, tRise = S.open + S.sink + S.beat;
    const sink = sm(seg(t, tSink, S.sink)), rise = sm(seg(t, tRise, S.rise));
    return { cut: sm(seg(t, 0, S.open)), rocketY: -ROCKET_SINK * sink, showRocket: sink < 1, boothY: -BOOTH_SINK * (1 - rise), showBooth: t >= tRise, solid: 'hole', k: c01(t / total) };
  }
  const tSink = S.pre, tRise = S.pre + S.sink + S.beat, tClose = tRise + S.rise;
  const sink = sm(seg(t, tSink, S.sink)), rise = sm(seg(t, tRise, S.rise));
  return { cut: 1 - sm(seg(t, tClose, S.close)), rocketY: -ROCKET_SINK * (1 - rise), showRocket: t >= tRise, boothY: -BOOTH_SINK * sink, showBooth: sink < 1, solid: 'hole', k: c01(t / total) };
}

/** a swap may start from `at` towards the other one (never while one is running) */
export const canSwap = (s: SwapState): boolean => !s.to;
export function startSwap(s: SwapState, to: SwapAt): SwapState {
  if (s.to || s.at === to) return s;
  return { at: s.at, to, t: 0 };
}
/** the clock: when the duration has passed the target is the new `at` (and the overshoot is dropped) */
export function stepSwap(s: SwapState, dt: number): SwapState {
  if (!s.to) return s;
  const t = s.t + Math.max(0, dt);
  return t >= swapDuration(s.to) ? { at: s.to, to: null, t: 0 } : { at: s.at, to: s.to, t };
}
export const isSwapping = (s: SwapState) => !!s.to;
/** what is up for the purposes of the host: while moving to the booth nothing counts as up (the rocket cannot be boarded, the booth cannot be entered) */
export const upNow = (s: SwapState): SwapAt | null => (s.to ? null : s.at);

/** is this ground point clear of the pit (so a swap may run without a walker in the hole)? */
export const clearOfPit = (x: number, z: number, margin = 0.3): boolean => Math.hypot(x - SWAP_AT.x, z - SWAP_AT.z) > HOLE_SOLID_R + margin;

/** where the walker (and the first-person view) stands to start a swap: in front of the pit's rim on the entrance side, a little to the east so the "rules" desk (0, -2.9) is not between the follower camera and the hero, and where the hero steps out when it leaves the booth */
export const SWAP_STAND = { x: 1.5, z: SWAP_AT.z + HOLE_SOLID_R + 0.8 };
/** the hero steps out of the booth onto the deck, in front of its curtain (the booth's front plane is 1.1 in front of the centre), and walks out to SWAP_STAND before the swap back */
export const BOOTH_FRONT_Z = SWAP_AT.z + 1.1;
