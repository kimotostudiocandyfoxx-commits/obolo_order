import { describe, expect, it } from 'vitest';
import { GEKI_DEFAULT, JUPITER_GEKI_LOOK, gekiConfigOf, gekiFlag, type GekiConfig } from './config';
import { createGekiMachine, type GekiPhase } from './machine';

const cfg = (o: Partial<GekiConfig> = {}): GekiConfig => ({ ...GEKI_DEFAULT, look: JUPITER_GEKI_LOOK, ...o });
const run = (m: ReturnType<typeof createGekiMachine>, sec: number, dt = 0.05) => { for (let t = 0; t < sec - 1e-9; t += dt) m.step(dt); };

describe('gekioshi machine', () => {
  it('walks idle -> bracing -> transformed -> ending -> sorting -> idle', () => {
    const seen: GekiPhase[] = [];
    const m = createGekiMachine(cfg(), { onPhase: (n) => seen.push(n), makeRunId: () => 'r1' });
    expect(m.press()).toBe(true);
    run(m, 0.4);
    expect(m.state.phase).toBe('idle'); // before the strain starts
    run(m, 0.3);
    expect(m.state.phase).toBe('bracing');
    run(m, 2.4);
    expect(m.state.phase).toBe('transformed');
    expect(m.state.runId).toBe('r1');
    expect(m.collect().ok).toBe(true);
    m.end('time');
    expect(m.state.phase).toBe('ending');
    run(m, GEKI_DEFAULT.endSec + 0.1);
    expect(m.state.phase).toBe('sorting'); // a work was collected: the sofa
    m.sortingDone();
    expect(m.state.phase).toBe('idle');
    expect(seen).toEqual(['bracing', 'transformed', 'ending', 'sorting', 'idle']);
  });
  it('a release before 3 s cancels (the strain winds back down)', () => {
    const m = createGekiMachine(cfg());
    m.press();
    run(m, 1.5);
    expect(m.state.phase).toBe('bracing');
    expect(m.state.brace).toBeGreaterThan(0.2);
    m.release();
    expect(m.state.phase).toBe('idle');
    run(m, 0.5);
    expect(m.state.brace).toBe(0);
    run(m, 5);
    expect(m.state.phase).toBe('idle'); // never transforms on its own
  });
  it('the hold is exactly holdMs (and ?gekiHold overrides it)', () => {
    const m = createGekiMachine(cfg({ holdMs: 3000 }));
    m.press();
    run(m, 2.9);
    expect(m.state.phase).toBe('bracing');
    run(m, 0.2);
    expect(m.state.phase).toBe('transformed');
    expect(gekiConfigOf(undefined, '?gekiHold=1200').holdMs).toBe(1200);
  });
  it('ends at the time cap (25 s) or the works cap (30), whichever is first', () => {
    const a = createGekiMachine(cfg());
    a.press(); run(a, 3.1);
    run(a, 24);
    expect(a.state.phase).toBe('transformed');
    run(a, 1.2);
    expect(a.state.phase).toBe('ending');
    expect(a.state.reason).toBe('time');
    const b = createGekiMachine(cfg());
    b.press(); run(b, 3.1);
    for (let i = 0; i < 29; i++) expect(b.collect().ok).toBe(true);
    expect(b.state.phase).toBe('transformed');
    expect(b.collect().ok).toBe(true); // the 30th
    expect(b.state.phase).toBe('ending');
    expect(b.state.reason).toBe('works');
    expect(b.collect().ok).toBe(false); // nothing beyond the cap
    expect(b.state.count).toBe(30);
    expect(b.collecting()).toBe(false);
  });
  it('URL overrides: ?gekiTime= ?gekiMax=; the flag is off by default', () => {
    const c = gekiConfigOf(undefined, '?gekiTime=8&gekiMax=5');
    expect(c.maxSec).toBe(8);
    expect(c.maxWorks).toBe(5);
    expect(gekiConfigOf(undefined, '').maxSec).toBe(25);
    expect(gekiConfigOf(undefined, '').maxWorks).toBe(30);
    expect(gekiFlag('')).toBe(false);
    expect(gekiFlag('?gekioshi=1')).toBe(true);
    expect(gekiFlag('?gekioshi=0')).toBe(false);
  });
  it('the hue cycle can never strobe (<= 3 Hz) whatever a planet asks', () => {
    expect(gekiConfigOf({ ...JUPITER_GEKI_LOOK, hueHz: 40 }, '').look.hueHz).toBe(3);
  });
  it('combo: a collect within comboSec climbs the pitch ladder, a pause resets it', () => {
    const m = createGekiMachine(cfg());
    m.press(); run(m, 3.1);
    expect(m.collect().step).toBe(0);
    run(m, 0.5);
    expect(m.collect().step).toBe(1);
    run(m, 0.5);
    expect(m.collect().step).toBe(2);
    run(m, 2);
    expect(m.collect().step).toBe(0);
  });
  it('a run with no works goes straight back to idle (nothing to sort); a second press during a run is ignored', () => {
    const m = createGekiMachine(cfg({ maxSec: 1 }));
    m.press(); run(m, 3.1);
    expect(m.press()).toBe(false);
    run(m, 1.2);
    expect(m.state.phase).toBe('ending');
    run(m, 1.2);
    expect(m.state.phase).toBe('idle');
  });
  it('a new run gets a new run id and a clean count', () => {
    let n = 0;
    const m = createGekiMachine(cfg(), { makeRunId: () => `run${++n}` });
    for (let k = 0; k < 2; k++) {
      m.press(); run(m, 3.1);
      m.collect();
      m.end('time'); run(m, 1.2);
      m.sortingDone();
    }
    expect(m.state.runId).toBe('run2');
    expect(m.state.count).toBe(1);
  });
  it('reduced motion: the transform is a short fade (0.25 s) and the hold is unchanged', () => {
    const m = createGekiMachine(cfg(), { reduced: true });
    m.press(); run(m, 3.1);
    run(m, 0.3);
    expect(m.state.morph).toBe(1);
  });
});
