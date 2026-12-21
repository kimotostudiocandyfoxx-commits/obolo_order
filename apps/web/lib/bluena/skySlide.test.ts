import { describe, expect, it } from 'vitest';
import { SKY, inSkyZone, skyDown, skyFlags, skyGo, skyInit, skyMove, skyStep, skyTapSide, skyUp, skyVisible } from './skySlide';

const REL = [true, true, true, false, false, false, false, false];
const W = 390;
const drag = (i: number, dx: number, ms = 400) => { let s = skyDown(skyInit(i), 200, 0); s = skyMove(s, 200 + dx, ms, W, 0, 2); return s; };

describe('sky slide', () => {
  it('a short slow drag springs back, a long one commits to the neighbour', () => {
    expect(skyUp(drag(0, -30), W, REL).picked).toBeNull();
    const r = skyUp(drag(0, -140), W, REL);
    expect(r.picked).toBe(1); expect(r.state.target).toBe(1);
  });
  it('a quick flick commits even when short; dragging right goes back', () => {
    expect(skyUp(drag(0, -60, 90), W, REL).picked).toBe(1);
    expect(skyUp(drag(1, 140), W, REL).picked).toBe(0);
  });
  it('the first planet and a locked neighbour only show a rubber band', () => {
    const s = drag(0, 300); expect(s.pos).toBeCloseTo(-(300 / W) * SKY.rubber, 5);
    expect(skyUp(s, W, REL).picked).toBeNull();
    const l = skyUp(drag(2, -200), W, REL); expect(l.picked).toBeNull(); expect(l.locked).toBe(true); expect(l.state.target).toBe(2);
    const first = skyUp(drag(0, 300), W, REL); expect(first.locked).toBe(false);
  });
  it('the spring settles on the target and sets the index; reduced motion jumps', () => {
    let s = skyGo(skyInit(0), 1, REL); s = { ...s, index: 0, target: 1 };
    for (let i = 0; i < 120; i++) s = skyStep(s, 1 / 60, false);
    expect(s.pos).toBe(1); expect(s.index).toBe(1);
    expect(skyStep({ ...skyInit(0), target: 2 }, 0.016, true).pos).toBe(2);
  });
  it('a committed swipe makes the neighbour the settled planet at once, so the next swipe counts from it', () => {
    const r = skyUp(drag(0, -140), W, REL);
    let s = r.state; expect(s.index).toBe(1);
    s = skyDown({ ...s, pos: 0.97 }, 200, 0); s = skyMove(s, 60, 300, W, 0, 2);
    expect(skyUp(s, W, REL).picked).toBe(2);
  });
  it('a tap on a locked strip icon changes nothing', () => { const s = skyInit(1); expect(skyGo(s, 5, REL)).toBe(s); expect(skyGo(s, 2, REL).target).toBe(2); });
  it('draws the planet and the neighbours peeking in (locked ones too)', () => {
    expect(skyVisible(0, 8).map((v) => v.i)).toEqual([0, 1]);
    expect(skyVisible(2, 8).map((v) => v.i)).toEqual([1, 2, 3]);
    expect(skyVisible(2, 8)[0].off).toBeCloseTo(-1, 5);
  });
  it('a tap on a side edge picks the neighbour; the middle does nothing; the target is at least 44 px', () => {
    expect(skyTapSide(10, 390)).toBe(-1); expect(skyTapSide(380, 390)).toBe(1); expect(skyTapSide(195, 390)).toBe(0);
    expect(skyTapSide(43, 300)).toBe(-1); expect(skyTapSide(46, 300)).toBe(0);
  });
  it('the bottom sky zone; the sky is on by default', () => {
    expect(inSkyZone(780, 844)).toBe(true); expect(inSkyZone(500, 844)).toBe(false); expect(inSkyZone(100, 844)).toBe(false);
    expect(skyFlags('')).toEqual({ sky: true, ground: false, pos: 'bottom' }); expect(skyFlags('?sky=1&ground=1')).toEqual({ sky: true, ground: true, pos: 'bottom' }); expect(skyFlags('?sky=0').sky).toBe(false); expect(skyFlags('?skypos=top').pos).toBe('top');
  });
});
