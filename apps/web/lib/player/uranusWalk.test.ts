import { describe, expect, it } from 'vitest';
import { passersIn } from './uranusWalk';

describe('the passers-by (client 2026-12-08: the street felt empty)', () => {
  it('stroll on both pavements, in range, and keep to their own stretch as time goes on', () => {
    const a = passersIn(0, 40, 0, 4);
    expect(a.length).toBeGreaterThan(10);
    expect(a.some((p) => p.x < 0) && a.some((p) => p.x > 0)).toBe(true);
    for (const p of a) {
      expect(p.z).toBeGreaterThanOrEqual(0);
      expect(p.z).toBeLessThan(40);
      expect(Math.abs(p.x)).toBeGreaterThan(1.3);
      expect(p.pic).toBeGreaterThanOrEqual(0);
      expect(p.pic).toBeLessThan(4);
    }
    const later = passersIn(0, 40, 5, 4);
    expect(later.length).toBeGreaterThan(10);
    expect(later.map((p) => p.z.toFixed(2))).not.toEqual(a.map((p) => p.z.toFixed(2)));
  });
  it('none without pictures', () => {
    expect(passersIn(0, 40, 0, 0)).toEqual([]);
  });
});
import {
  FAN_LEAN,
  GUST,
  WALK,
  atBooth,
  boothAhead,
  boothLean,
  boothPull,
  boothsIn,
  bunchOf,
  cardGone,
  dragSteer,
  gustGap,
  gustLift,
  newWalker,
  propsIn,
  restAngle,
  stepBalloons,
  stepGait,
  stepWalker,
  tieBalloon,
  walkBob,
  walkProject,
  type Walker,
} from './uranusWalk';
import { URANUS_MODE_LABEL, URANUS_SHOW_MODES, uranusStartMode } from './uranusShow';

const run = (w: Walker, go: boolean, jog: boolean, steer: number, secs: number, dt = 1 / 60) => {
  for (let t = 0; t < secs; t += dt) w = stepWalker(w, go, jog, steer, dt);
  return w;
};

describe('風船さんぽ', () => {
  it('is Uranus’s 動かして遊ぶ; the home’s objects and a shop’s gacha open straight into a mode', () => {
    expect(URANUS_SHOW_MODES.find((m) => m.sub === '動かして遊ぶ')?.id).toBe('walk');
    expect(URANUS_SHOW_MODES.some((m) => m.id === 'gacha')).toBe(false);
    expect(uranusStartMode('watch')).toBe('runway');
    expect(uranusStartMode('play')).toBe('walk');
    expect(uranusStartMode('gacha')).toBe('gacha');
    expect(URANUS_MODE_LABEL.walk).toBe('風船さんぽ');
  });

  it('walks while held, jogs when held on, and comes to a stop when let go', () => {
    let w = run(newWalker(), true, false, 0, 2);
    expect(w.v).toBeGreaterThan(WALK.walk * 0.95);
    expect(w.v).toBeLessThanOrEqual(WALK.walk + 1e-9);
    const z = w.z;
    w = run(w, true, true, 0, 2);
    expect(w.v).toBeGreaterThan(WALK.walk * 1.6);
    w = run(w, false, false, 0, 2);
    expect(w.v).toBe(0);
    const still = w.z;
    w = run(w, false, false, 0, 1);
    expect(w.z).toBe(still);
    expect(still).toBeGreaterThan(z);
  });

  it('steers towards the finger’s side and never off the street', () => {
    const r = run(newWalker(), true, false, 1, 6);
    expect(r.x).toBe(1);
    const l = run(newWalker(), true, false, -1, 6);
    expect(l.x).toBe(-1);
    expect(dragSteer(0, 400)).toBe(-1);
    expect(dragSteer(400, 400)).toBe(1);
    expect(dragSteer(200, 400)).toBe(0);
  });

  it('steps once a beat walking and settles onto the beat; twice as often jogging; the feet come to rest standing', () => {
    let p = 0.3;
    const bps = 2;
    let beat = 0;
    for (let t = 0; t < 6; t += 1 / 60) {
      beat += bps / 60;
      p = stepGait(p, WALK.walk, bps, beat, 1 / 60);
    }
    let gap = (beat - p) % 1;
    if (gap > 0.5) gap -= 1;
    if (gap < -0.5) gap += 1;
    expect(Math.abs(gap)).toBeLessThan(0.05);
    const a = p;
    for (let t = 0; t < 1; t += 1 / 60) p = stepGait(p, WALK.jog, bps, beat, 1 / 60);
    expect(p - a).toBeGreaterThan(bps * 1.7);
    for (let t = 0; t < 2; t += 1 / 60) p = stepGait(p, 0, bps, beat, 1 / 60);
    expect(p).toBe(Math.round(p));
    expect(walkBob(p, 0)).toEqual({ lift: 0, sway: expect.any(Number), squash: 0 });
  });

  it('puts the booths on the kerbs, right then left, the goods in turn', () => {
    const bs = boothsIn(0, 100, 3);
    expect(bs[0]).toMatchObject({ n: 0, z: WALK.boothFirst, side: 1, goods: 0 });
    expect(bs[1]).toMatchObject({ side: -1, goods: 1 });
    expect(bs[3].goods).toBe(0);
    for (const b of bs) expect(Math.abs(b.x)).toBeGreaterThan(1);
    expect(boothsIn(0, 100, 0)).toEqual([]);
    expect(boothAhead(0, 3)?.n).toBe(0);
    expect(boothAhead(WALK.boothFirst + 1, 3)?.n).toBe(1);
  });

  it('wakes a booth only when you come up to it on its side, and lets it go once you have walked on', () => {
    const b = boothsIn(0, 100, 2)[0];
    const near = (x: number, dz: number): Walker => ({ x, h: 0, z: b.z - dz, v: 1 });
    expect(atBooth(near(0.6, 1), b)).toBe(true);
    expect(atBooth(near(-0.6, 1), b)).toBe(false);
    expect(atBooth(near(0, 1), b)).toBe(false);
    expect(atBooth(near(0.6, WALK.wake + 0.5), b)).toBe(false);
    expect(cardGone({ x: 0.6, h: 0, z: b.z + 2, v: 1 }, b)).toBe(true);
    expect(cardGone({ x: 0.6, h: 0, z: b.z, v: 1 }, b)).toBe(false);
  });

  it('draws you gently over to a booth even walking straight down the middle; the edge glow points to one on the other side', () => {
    const b = boothsIn(0, 100, 2)[0];
    let w: Walker = { x: 0, h: 0, z: b.z - 6, v: WALK.walk };
    for (let t = 0; t < 2.4; t += 1 / 60) w = { ...w, z: w.z + WALK.walk / 60, x: w.x + boothPull(w, b, 1 / 60) };
    expect(w.x).toBeGreaterThan(WALK.side);
    expect(atBooth(w, b)).toBe(true);
    // steering away keeps you off it; not steering, you are drawn over even from the far side
    expect(boothPull({ x: -0.3, h: 0, z: b.z - 3, v: 2 }, b, 0.1, -1)).toBe(0);
    expect(boothPull({ x: -0.8, h: 0, z: b.z - 3, v: 2 }, b, 0.1)).toBeGreaterThan(0);
    expect(boothPull({ x: 0.3, h: 0, z: b.z - 3, v: 0 }, b, 0.1)).toBe(0);
    expect(boothLean({ x: -0.5, h: 0, z: 0, v: 1 }, b)).toBeGreaterThan(0);
    expect(boothLean({ x: 0.5, h: 0, z: 0, v: 1 }, b)).toBe(0);
  });

  it('lines the street with lamps and candy trees outside the booths, the same every time', () => {
    const a = propsIn(0, 40);
    expect(a.length).toBeGreaterThan(8);
    expect(a).toEqual(propsIn(0, 40));
    for (const p of a) expect(Math.abs(p.x)).toBeGreaterThan(WALK.boothX);
    expect(a.some((p) => p.pic === 0) && a.some((p) => p.pic === 1)).toBe(true);
  });

  it('lifts you on a gust and sets you down again', () => {
    expect(gustLift(0)).toBe(0);
    expect(gustLift(GUST.len)).toBe(0);
    expect(gustLift(GUST.len * 0.4)).toBeCloseTo(1, 5);
    expect(gustLift(GUST.len * 0.2)).toBeGreaterThan(0.5);
    expect(gustGap(0)).toBe(GUST.first);
    for (let k = 1; k < 20; k++) {
      expect(gustGap(k)).toBeGreaterThanOrEqual(GUST.every - GUST.jitter);
      expect(gustGap(k)).toBeLessThanOrEqual(GUST.every + GUST.jitter);
    }
  });

  it('keeps the balloons above the hand on their strings, fanned out, swaying with the wind', () => {
    let bs = [0, 1, 2, 3].map((i) => tieBalloon('#ff9ad5', i, 4, 100));
    for (let t = 0; t < 4; t += 1 / 60) bs = stepBalloons(bs, 100, 0, 1 / 60);
    for (const b of bs) {
      expect(Math.hypot(b.x, b.y)).toBeLessThanOrEqual(100 + 1e-6);
      expect(b.y).toBeLessThan(-60);
    }
    // fanned: left to right in tie order
    expect(bs[0].x).toBeLessThan(bs[3].x);
    const calm = bs.map((b) => b.x);
    for (let t = 0; t < 1; t += 1 / 60) bs = stepBalloons(bs, 100, 200, 1 / 60);
    bs.forEach((b, i) => expect(b.x).toBeGreaterThan(calm[i]));
    expect(restAngle(0, 1)).toBe(FAN_LEAN);
  });

  it('holds your own balloon and one for each person met, in the order met, none twice', () => {
    const col = (id: string) => `#${id.repeat(6).slice(0, 6)}`;
    expect(bunchOf('#ffffff', ['a', 'b', 'a', 'c'], col)).toEqual(['#ffffff', '#aaaaaa', '#bbbbbb', '#cccccc']);
    expect(bunchOf(null, [], col)).toEqual([]);
  });

  it('draws the street in perspective: nearer is bigger and lower, behind the camera is not drawn', () => {
    const near = walkProject(0, 0, 2, 0, 390, 844, 0.44)!;
    const far = walkProject(0, 0, 20, 0, 390, 844, 0.44)!;
    expect(near.s).toBeGreaterThan(far.s);
    expect(near.sy).toBeGreaterThan(far.sy);
    expect(far.sy).toBeGreaterThan(844 * 0.44);
    expect(walkProject(0, 0, 0, 0, 390, 844, 0.44)).toBeNull();
  });
});
