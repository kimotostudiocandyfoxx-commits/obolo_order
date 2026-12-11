import { describe, expect, it } from 'vitest';
import { acPlan, acShownCount, coverOf, formBox, isWide, onScreen, poseSize } from './layout';
import { AC_STAGES, acStageFor, type AcPlace } from './stages';
import { palmOf, SAMPLE_AC_PEOPLE } from './personas';

const moon = AC_STAGES.moon!;
const PLANETS = Object.keys(AC_STAGES).filter((k) => k !== 'moon') as AcPlace[];
const PHONE = [390, 844] as const;
const IPAD_WIDE = [1180, 820] as const;

describe('acPlan — the Moon hall (no things)', () => {
  it('fills the floor first, three tiers of different sizes', () => {
    const s = acPlan(moon, ...PHONE, 3).slots;
    expect(s.map((x) => x.role)).toEqual(['stand', 'stand', 'stand']);
    const hs = s.map((x) => (x.role === 'portrait' ? 0 : x.h));
    expect(hs[0]).toBeGreaterThan(hs[1]);
    expect(hs[1]).toBeGreaterThan(hs[2]);
  });
  it('the nearest is cut at the bottom; the others stand inside the box', () => {
    const [near, mid, far] = acPlan(moon, ...PHONE, 3).slots as { top: number; h: number }[];
    expect(near.top + near.h).toBeGreaterThan(1);
    expect(mid.top + mid.h).toBeLessThan(1);
    expect(far.top + far.h).toBeLessThan(mid.top + mid.h);
  });
  it('4 or more: the last is the portrait, the rest fly; at most 7', () => {
    expect(acPlan(moon, ...PHONE, 4).slots.map((x) => x.role)).toEqual(['stand', 'stand', 'stand', 'portrait']);
    expect(acPlan(moon, ...PHONE, 6).slots.map((x) => x.role)).toEqual(['stand', 'stand', 'stand', 'fly', 'fly', 'portrait']);
    expect(acPlan(moon, ...PHONE, 20).slots).toHaveLength(7);
    expect(acPlan(moon, ...PHONE, 20).things).toEqual([]);
  });
  it('no portrait: the 4th and on fly', () => {
    expect(acPlan(moon, ...PHONE, 4, { portrait: false }).slots.map((x) => x.role)).toEqual(['stand', 'stand', 'stand', 'fly']);
  });
});

describe('acPlan — a planet (the slot swap)', () => {
  it('portrait phone: the seat takes a floor tier, the vehicle a flying slot — 2 on the floor, 2 flying, the special one', () => {
    for (const p of PLANETS) {
      const plan = acPlan(AC_STAGES[p]!, ...PHONE, 20);
      expect(plan.slots.map((x) => x.role)).toEqual(['stand', 'stand', 'fly', 'fly', 'portrait']);
      expect(plan.things.map((t) => t.kind).sort()).toEqual(['mine', 'ride', 'seat']);
      expect(plan.portraitAt).not.toBeNull();
    }
  });
  it('the nearest member stays; the seat floats where the tier it took stood', () => {
    for (const p of PLANETS) {
      const st = AC_STAGES[p]!;
      const plan = acPlan(st, ...PHONE, 20);
      const near = plan.slots[0] as { h: number };
      expect(near.h).toBeCloseTo(st.floor[0].h);
      const seat = plan.things.find((t) => t.kind === 'seat')!;
      const tier = st.floor[st.things!.seat === 'mid' ? 1 : 2];
      expect(seat.cx).toBe(tier.cx);
      expect(seat.cy + seat.h / 2).toBeLessThan(tier.feet);
    }
  });
  it('your place glows on its painted landmark (on the phone it is on the screen)', () => {
    for (const p of PLANETS) {
      const mine = acPlan(AC_STAGES[p]!, ...PHONE, 5).things.find((t) => t.kind === 'mine')!;
      expect(mine.aura).toBe(true);
      expect(mine.cx).toBeGreaterThan(0.05);
      expect(mine.cx).toBeLessThan(0.95);
    }
  });
  it('sideways (iPad): more members — up to 8, fewer where the portrait form is painted large — the things keep their spots', () => {
    for (const p of PLANETS) {
      const plan = acPlan(AC_STAGES[p]!, ...IPAD_WIDE, 20);
      expect(plan.wide).toBe(true);
      expect(plan.slots.length).toBeGreaterThanOrEqual(7);
      expect(plan.slots.length).toBeLessThanOrEqual(8);
      expect(plan.things.filter((t) => t.kind !== 'mine').length).toBe(2);
    }
  });
  it('sideways the portrait form is still on its painted place', () => {
    for (const p of ['moon', ...PLANETS] as AcPlace[]) expect(acPlan(AC_STAGES[p]!, ...IPAD_WIDE, 20).portraitAt).not.toBeNull();
  });
  it('the right-hand ones are mirrored to face the centre', () => {
    for (const p of PLANETS) for (const s of acPlan(AC_STAGES[p]!, ...PHONE, 20).slots) if (s.role !== 'portrait') expect(s.mirror).toBe(s.cx > 0.5);
  });
  it('acShownCount follows the phone plan', () => {
    expect(acShownCount(20, true, AC_STAGES.saturn)).toBe(5);
    expect(acShownCount(20, true, moon)).toBe(7);
    expect(acShownCount(2, true, moon)).toBe(2);
  });
});

describe('cover', () => {
  it('a point of the painting lands where object-fit cover puts it', () => {
    const c = coverOf(moon, 390, 844);
    expect(onScreen(c, moon, [0, 0])[1]).toBeCloseTo(0);
    expect(onScreen(c, moon, [0, 1])[1]).toBeCloseTo(844);
    expect(isWide(1180, 820)).toBe(true);
    expect(isWide(820, 1180)).toBe(false);
  });
  it('a circle form is as tall as wide on the screen', () => {
    const b = formBox({ form: 'bubble', c: [0.5, 0.3], r: 0.2 }, 1024 / 1536);
    expect(b.w * 1024).toBeCloseTo(b.h * 1536);
  });
});

describe('poseSize / palmOf', () => {
  it('a pose takes its slot height', () => {
    expect(poseSize({ h: 0.5 }, 0.6, 400, 800)).toEqual({ w: 240, h: 400 });
  });
  it('mirroring moves the palm to the other side', () => {
    const p = SAMPLE_AC_PEOPLE[0].persona.stand;
    expect(palmOf(p, false)[0]).toBeGreaterThan(0.5);
    expect(palmOf(p, true)[0]).toBeLessThan(0.5);
  });
  it('the 8 samples each have both poses with a palm inside the picture', () => {
    expect(SAMPLE_AC_PEOPLE).toHaveLength(8);
    for (const p of SAMPLE_AC_PEOPLE)
      for (const pose of [p.persona.stand, p.persona.fly!]) for (const v of pose.palm) expect(v).toBeGreaterThan(0), expect(v).toBeLessThan(1);
  });
});

describe('acStageFor', () => {
  it('all nine homes are live; off turns every one off', () => {
    for (const p of ['moon', ...PLANETS] as AcPlace[]) expect(acStageFor(p)).not.toBeNull();
    expect(acStageFor('moon', true, 'off')).toBeNull();
  });
});
