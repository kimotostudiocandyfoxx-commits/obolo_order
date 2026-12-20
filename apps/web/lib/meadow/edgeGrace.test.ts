import { describe, expect, it } from 'vitest';
import { EDGE_GRACE_CALM_S, EDGE_GRACE_S, EDGE_SLOW, edgeGraceSeconds, edgeGraceStart, edgeSpeedOf, stepEdgeGrace, type EdgeGrace } from './edgeGrace';

const run = (g: EdgeGrace, out: boolean, secs: number, graceS = EDGE_GRACE_S, dt = 1 / 60) => {
  for (let t = 0; t < secs - 1e-9; t += dt) g = stepEdgeGrace(g, out, dt, graceS);
  return g;
};

describe('the forgiving plaza edge (owner 12/19)', () => {
  it('pushing out starts a grace: slower, no lift-off yet', () => {
    const g = run(edgeGraceStart(), true, 0.5);
    expect(g.phase).toBe('grace');
    expect(edgeSpeedOf(g)).toBeLessThan(0.7);
    expect(edgeSpeedOf(run(edgeGraceStart(), true, 1.2))).toBeCloseTo(EDGE_SLOW, 2);
  });
  it('turning back within the grace cancels cleanly: no flight, the timer is reset, speed comes back', () => {
    let g = run(edgeGraceStart(), true, 1.2);
    g = run(g, false, 0.1);
    expect(g.phase).toBe('in');
    expect(g.t).toBe(0);
    g = run(g, false, 0.5);
    expect(edgeSpeedOf(g)).toBe(1);
    // a new push starts a full grace again (no partial carry-over to the commit)
    expect(run(g, true, 1.2).phase).toBe('grace');
  });
  it('still out after the grace: the lift-off commits (and stays committed)', () => {
    const g = run(edgeGraceStart(), true, EDGE_GRACE_S + 0.05);
    expect(g.phase).toBe('commit');
    expect(run(g, false, 1).phase).toBe('commit');
  });
  it('reduced motion: a shorter 0.8 s grace, no slow-down drift', () => {
    const s = edgeGraceSeconds('', true)!;
    expect(s).toBe(EDGE_GRACE_CALM_S);
    expect(run(edgeGraceStart(), true, 0.85, s).phase).toBe('commit');
    expect(edgeSpeedOf(run(edgeGraceStart(), true, 0.5, s), true)).toBe(1);
  });
  it('the lab flags: ?edgeGrace=<ms> clamped to 1-2 s, ?edgeGrace=off = the old instant lift-off', () => {
    expect(edgeGraceSeconds('')).toBe(EDGE_GRACE_S);
    expect(edgeGraceSeconds('?edgeGrace=1200')).toBe(1.2);
    expect(edgeGraceSeconds('?edgeGrace=5000')).toBe(2);
    expect(edgeGraceSeconds('?edgeGrace=off')).toBeNull();
  });
});
