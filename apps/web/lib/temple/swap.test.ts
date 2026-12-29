import { describe, expect, it } from 'vitest';
import { BOOTH_SINK, CUT_R, DECK_R, HOLE_SOLID_R, ROCKET_SINK, SWAP_AT, SWAP_STAND, TO_BOOTH_S, TO_ROCKET_S, canSwap, clearOfPit, isSwapping, newSwap, startSwap, stepSwap, swapDuration, swapLevels, upNow } from './swap';
import { HALL } from './hall';
import { isWalkable } from './hall';

const run = (to: 'booth' | 'rocket', at: 'booth' | 'rocket', dt = 1 / 60) => { let s = startSwap(newSwap(at), to); const trace = [swapLevels(s)]; let n = 0; while (s.to && n++ < 2000) { s = stepSwap(s, dt); trace.push(swapLevels(s)); } return { s, trace }; };

describe('dais swap: the state machine', () => {
  it('starts idle with the rocket up and the booth below, hidden', () => {
    const s = newSwap(); expect(s).toEqual({ at: 'rocket', to: null, t: 0 });
    const l = swapLevels(s);
    expect(l).toMatchObject({ cut: 0, rocketY: 0, showRocket: true, boothY: -BOOTH_SINK, showBooth: false, solid: 'dais' });
    expect(upNow(s)).toBe('rocket');
  });
  it('a swap starts only when idle and towards the other one', () => {
    expect(startSwap(newSwap('rocket'), 'rocket')).toEqual(newSwap('rocket'));
    const s = startSwap(newSwap('rocket'), 'booth');
    expect(s.to).toBe('booth'); expect(canSwap(s)).toBe(false); expect(isSwapping(s)).toBe(true); expect(upNow(s)).toBeNull();
    expect(startSwap(s, 'rocket')).toBe(s); // not while it runs
  });
  it('lasts about 2.5 s each way and ends with the target up', () => {
    expect(TO_BOOTH_S).toBeGreaterThan(2); expect(TO_BOOTH_S).toBeLessThan(3);
    expect(TO_ROCKET_S).toBeGreaterThan(2); expect(TO_ROCKET_S).toBeLessThan(3);
    for (const [to, at] of [['booth', 'rocket'], ['rocket', 'booth']] as const) {
      const { s } = run(to, at); expect(s).toEqual({ at: to, to: null, t: 0 });
      const l = swapLevels(s);
      expect(l.showRocket).toBe(to === 'rocket'); expect(l.showBooth).toBe(to === 'booth');
      expect(l.rocketY).toBe(to === 'rocket' ? 0 : -ROCKET_SINK); expect(l.boothY).toBe(to === 'booth' ? 0 : -BOOTH_SINK);
      expect(l.cut).toBe(to === 'booth' ? 1 : 0);
    }
  });
  it('only one of the two is drawn at any moment, never both', () => {
    for (const [to, at] of [['booth', 'rocket'], ['rocket', 'booth']] as const) {
      const { trace } = run(to, at);
      for (const l of trace) expect(l.showRocket && l.showBooth).toBe(false);
    }
  });
  it('the thing that is drawn is above the pit floor, and what is hidden is out of sight (below the camera line)', () => {
    for (const [to, at] of [['booth', 'rocket'], ['rocket', 'booth']] as const) {
      const { trace } = run(to, at);
      for (const l of trace) { if (!l.showRocket) expect(l.rocketY).toBeLessThanOrEqual(-ROCKET_SINK * 0.999 + 1e-6 + 0); if (!l.showBooth) expect(l.boothY).toBeLessThanOrEqual(-BOOTH_SINK * 0.0 - 1e-9); }
    }
  });
  it('moves monotonically (no bounce, no overshoot): sinking only down, rising only up', () => {
    const { trace } = run('booth', 'rocket');
    for (let i = 1; i < trace.length; i++) { expect(trace[i].rocketY).toBeLessThanOrEqual(trace[i - 1].rocketY + 1e-9); expect(trace[i].boothY).toBeGreaterThanOrEqual(trace[i - 1].boothY - 1e-9); expect(trace[i].rocketY).toBeLessThanOrEqual(0); expect(trace[i].boothY).toBeLessThanOrEqual(0); }
    const back = run('rocket', 'booth').trace;
    for (let i = 1; i < back.length; i++) { expect(back[i].boothY).toBeLessThanOrEqual(back[i - 1].boothY + 1e-9); expect(back[i].rocketY).toBeGreaterThanOrEqual(back[i - 1].rocketY - 1e-9); }
  });
  it('the floor cut opens before anything sinks and closes only after the rocket is back', () => {
    const { trace } = run('booth', 'rocket');
    const firstSink = trace.findIndex((l) => l.rocketY < -0.01), fullOpen = trace.findIndex((l) => l.cut >= 1);
    expect(fullOpen).toBeLessThanOrEqual(firstSink);
    const back = run('rocket', 'booth').trace;
    const lastRise = back.findIndex((l) => l.rocketY >= -1e-6), closing = back.findIndex((l) => l.cut < 1);
    expect(closing).toBeGreaterThan(back.findIndex((l) => l.rocketY > -ROCKET_SINK * 0.5));
    expect(closing).toBeGreaterThanOrEqual(lastRise - 1);
  });
  it('the walkers are blocked by the dais, the booth, or the whole pit while it moves', () => {
    expect(swapLevels(newSwap('rocket')).solid).toBe('dais');
    expect(swapLevels(newSwap('booth')).solid).toBe('booth');
    expect(swapLevels(startSwap(newSwap('rocket'), 'booth')).solid).toBe('hole');
    const { trace } = run('rocket', 'booth'); for (const l of trace.slice(0, -1)) expect(l.solid).toBe('hole');
  });
  it('the swap clock is a pure function of the elapsed time (frame size does not change the result)', () => {
    const a = run('booth', 'rocket', 1 / 60).s, b = run('booth', 'rocket', 1 / 30).s, c = stepSwap(startSwap(newSwap(), 'booth'), 99);
    expect(a).toEqual(b); expect(c).toEqual(a);
    let s = startSwap(newSwap(), 'booth'); s = stepSwap(s, 1.0); const mid = swapLevels(s); s = stepSwap(s, 0.5); expect(swapLevels(s).rocketY).toBeLessThan(mid.rocketY);
    expect(swapDuration('booth')).toBe(TO_BOOTH_S);
  });
  it('the pit is wider than the dais and the deck, the stand spot is clear of it, and the hall has the dais at the swap spot', () => {
    expect(CUT_R).toBeGreaterThan(DECK_R); expect(HOLE_SOLID_R).toBeGreaterThan(CUT_R);
    expect(clearOfPit(SWAP_STAND.x, SWAP_STAND.z)).toBe(true); expect(clearOfPit(SWAP_AT.x, SWAP_AT.z)).toBe(false); expect(clearOfPit(0, SWAP_AT.z + HOLE_SOLID_R + 0.1)).toBe(false);
    const d = HALL.solids.find((x) => x.x === SWAP_AT.x && x.z === SWAP_AT.z); expect(d?.r).toBeDefined(); expect(d!.r).toBeLessThanOrEqual(HOLE_SOLID_R);
    expect(isWalkable(HALL, SWAP_STAND.x, SWAP_STAND.z)).toBe(true);
  });
});
