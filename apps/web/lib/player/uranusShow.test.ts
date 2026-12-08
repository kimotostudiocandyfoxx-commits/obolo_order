import { describe, expect, it } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';
import {
  KNOB,
  RUNWAY,
  URANUS_BOXES,
  URANUS_SHOW_MODES,
  capsuleColours,
  coverMap,
  deckOrder,
  dropCapsule,
  flashesIn,
  machineLayout,
  modelPose,
  newKnob,
  runwayPhaseAt,
  runwayTurn,
  showGoods,
  spinScaleX,
  stepBob,
  stepCapsule,
  stepKnob,
  sweep,
  walkAt,
} from './uranusShow';

const work = (id: string): HomeWork => ({ id, kind: 'goods', title: id, author: { id: 'a', name: 'a' } }) as unknown as HomeWork;
const person = (id: string, n: number): HomePerson => ({ id, name: id, rel: 'other', figure: null, sprite: '', face: null, works: Array.from({ length: n }, (_, i) => work(`${id}-${i}`)) }) as unknown as HomePerson;

describe('天王星のショー', () => {
  it('has the two modes: ランウェイ to watch, 風船さんぽ to play (the gacha lives in the shops)', () => {
    expect(URANUS_SHOW_MODES.map((m) => [m.id, m.label, m.sub])).toEqual([
      ['runway', 'ランウェイ', '見て楽しむ'],
      ['walk', '風船さんぽ', '動かして遊ぶ'],
    ]);
  });

  it('takes one goods from each person in the home order, no one twice, at most max', () => {
    const ppl = [person('a', 3), person('b', 0), person('c', 2), person('a', 1)];
    expect(showGoods(ppl).map((g) => g.work.id)).toEqual(['a-0', 'c-0']);
    expect(showGoods(ppl, 2).map((g) => g.work.id)).toEqual(['a-0', 'c-0', 'a-1', 'c-1']);
    expect(showGoods(Array.from({ length: 30 }, (_, i) => person(`p${i}`, 1))).length).toBe(14);
  });

  it('lays a picture like object-fit: cover, keeping the share asked for', () => {
    const m = coverMap(390, 844, 0.5625, 0.5, 0.3);
    expect(m.h).toBeCloseTo(844);
    expect(m.w).toBeCloseTo(844 * 0.5625);
    expect(m.x).toBeCloseTo((390 - m.w) / 2);
    expect(m.y).toBeCloseTo(0);
    const ipad = coverMap(820, 1180, 0.5625, 0.5, 0.3);
    expect(ipad.w).toBeCloseTo(820);
    expect(ipad.y).toBeCloseTo((1180 - ipad.h) * 0.3);
  });

  it('runs a model through walk, pose and leave, the next one stepping out before the last has gone', () => {
    expect(runwayPhaseAt(0).phase).toBe('walk');
    expect(runwayPhaseAt(RUNWAY.walk + 0.1).phase).toBe('pose');
    expect(runwayPhaseAt(RUNWAY.walk + RUNWAY.pose + 0.1).phase).toBe('leave');
    expect(runwayPhaseAt(RUNWAY.walk + RUNWAY.pose + RUNWAY.leave + 0.1).phase).toBe('done');
    expect(runwayTurn()).toBeLessThan(RUNWAY.walk + RUNWAY.pose + RUNWAY.leave);
  });

  it('walks in perspective: from the entrance to the front, growing faster as they come near', () => {
    const R = URANUS_BOXES.runway;
    const a = walkAt(0, R.from, R.to, R.farH, R.nearH);
    const b = walkAt(1, R.from, R.to, R.farH, R.nearH);
    expect(a.y).toBeCloseTo(R.from[1]);
    expect(a.h).toBeCloseTo(R.farH);
    expect(b.y).toBeCloseTo(R.to[1]);
    expect(b.h).toBeCloseTo(R.nearH);
    const mid = walkAt(0.5, R.from, R.to, R.farH, R.nearH);
    // half the walk in depth is less than half the way down the screen
    expect(mid.y - R.from[1]).toBeLessThan((R.to[1] - R.from[1]) / 2);
    // the height grows with the feet going down (the feet stay on the catwalk's lines)
    for (let u = 0; u <= 1; u += 0.1) {
      const p = walkAt(u, R.from, R.to, R.farH, R.nearH);
      expect((p.h - R.farH) / (R.nearH - R.farH)).toBeCloseTo((p.y - R.from[1]) / (R.to[1] - R.from[1]), 5);
    }
  });

  it('steps once a beat and poses with a hop then a twirl, mirrored half way round', () => {
    expect(stepBob(3).lift).toBeCloseTo(0);
    expect(stepBob(3.5).lift).toBeCloseTo(1);
    const p0 = modelPose('pose', 0.2 / RUNWAY.pose, RUNWAY.pose, 1);
    expect(p0.hop).toBeGreaterThan(0.5);
    expect(p0.walking).toBe(false);
    expect(spinScaleX(0)).toBeCloseTo(1);
    expect(spinScaleX(0.25)).toBeCloseTo(0);
    expect(spinScaleX(0.5)).toBeCloseTo(-1);
    expect(spinScaleX(1)).toBeCloseTo(1);
    const off = modelPose('leave', 1, RUNWAY.pose, -1);
    expect(off.side).toBeLessThan(-1);
    expect(off.fade).toBeCloseTo(0);
  });

  it('bursts the flashes as they stop, then a few now and then, at the seats', () => {
    const first = flashesIn(0, 1.2, 3);
    expect(first.length).toBeGreaterThanOrEqual(10);
    for (const [x, y] of first) {
      expect(x < 0.35 || x > 0.65).toBe(true);
      expect(y).toBeGreaterThanOrEqual(0.45);
    }
    expect(flashesIn(1.2, RUNWAY.pose, 3).length).toBeGreaterThan(2);
    expect(flashesIn(0, 1.2, 3)).toEqual(flashesIn(0, 1.2, 3));
  });

  it('turns the knob one way only, clicking at each detent, and drops a capsule after a full turn', () => {
    let k = newKnob();
    let clicks = 0;
    let drops = 0;
    // held: it is driven round
    for (let i = 0; i < 400 && !drops; i++) {
      const r = stepKnob(k, KNOB.hold, 1 / 60);
      k = r.knob;
      clicks += r.clicks;
      if (r.dropped) drops++;
    }
    expect(drops).toBe(1);
    expect(clicks).toBe(KNOB.detents);
    expect(k.base).toBeCloseTo(KNOB.drop);
    // dragged backwards: nothing
    const back = stepKnob(k, { to: k.a - 1 }, 1 / 60);
    expect(back.knob.a).toBeCloseTo(k.a);
    expect(back.clicks).toBe(0);
  });

  it('keeps turning after a flick and settles forwards into a detent', () => {
    let k = { a: 0.1, w: 6, base: 0 };
    for (let i = 0; i < 600; i++) k = stepKnob(k, null, 1 / 60).knob;
    const det = (Math.PI * 2) / KNOB.detents;
    expect(k.w).toBe(0);
    expect(k.a).toBeGreaterThan(0.1 + det);
    expect(Math.abs(k.a / det - Math.round(k.a / det))).toBeLessThan(0.01);
  });

  it('reads a finger sweeping round the knob: clockwise positive, across the wrap too', () => {
    // screen y grows downwards, so clockwise on the screen is a growing atan2 angle
    expect(sweep(0, 0, 10, 0, 0, 10)).toBeCloseTo(Math.PI / 2);
    expect(sweep(0, 0, 0, 10, 10, 0)).toBeCloseTo(-Math.PI / 2);
    expect(sweep(0, 0, -10, 1, -10, -1)).toBeGreaterThan(0);
    expect(sweep(0, 0, 10, 0, 1, 1)).toBe(0);
  });

  it('brings everyone once before anyone twice, never the same one twice in a row', () => {
    const a = deckOrder(7, 0);
    expect([...a].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const b = deckOrder(7, 1, a[a.length - 1]);
    expect([...b].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(b[0]).not.toBe(a[a.length - 1]);
    expect(deckOrder(1, 3, 0)).toEqual([0]);
  });

  it('drops, bounces lower each time and rolls the capsule to rest in front', () => {
    let c = dropCapsule(100, 40, 1);
    let bounces = 0;
    let lastPeak = Infinity;
    let peak = 0;
    let rising = false;
    for (let i = 0; i < 60 * 8 && !c.still; i++) {
      const r = stepCapsule(c, 1 / 60, 200, 30);
      if (r.bounced) {
        bounces++;
        if (peak) {
          expect(peak).toBeLessThan(lastPeak);
          lastPeak = peak;
        }
        peak = 0;
        rising = true;
      }
      if (rising) peak = Math.max(peak, r.cap.y);
      c = r.cap;
    }
    expect(c.still).toBe(true);
    expect(bounces).toBeGreaterThanOrEqual(2);
    expect(Math.abs(c.x - 200)).toBeLessThan(6);
    expect(c.fwd).toBe(1);
  });

  it('colours a capsule from its maker: the colour below, a pale top of the same hue', () => {
    expect(capsuleColours('#ff0000')).toEqual({ bottom: 'rgb(255,0,0)', top: 'rgb(255,199,199)', band: 'rgb(255,115,115)' });
    expect(capsuleColours('nope').bottom).toBe('rgb(255,154,213)');
  });

  it('stands the machine on the rug upright and to the left sideways, always on the screen', () => {
    for (const [W, H] of [
      [390, 844],
      [844, 390],
      [820, 1180],
      [1440, 900],
    ]) {
      const m = machineLayout(W, H, URANUS_BOXES.machine.aspect);
      expect(m.x).toBeGreaterThanOrEqual(0);
      expect(m.y).toBeGreaterThanOrEqual(0);
      expect(m.x + m.w).toBeLessThanOrEqual(W);
      expect(m.y + m.h).toBeLessThanOrEqual(H);
      expect(m.wide).toBe(W > H * 1.1);
    }
  });
});
