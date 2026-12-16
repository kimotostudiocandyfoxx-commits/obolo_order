import { describe, expect, it } from 'vitest';
import { acPlan, acShownCount, coverOf, formBox, isWide, movedSlot, onScreen, poseSize, tagShifts } from './layout';
import { AC_OWN_AT, AC_OWN_WIDE, AC_RIDE_AT, AC_SEAT_AT, AC_STAGES, acStageFor, type AcPlace } from './stages';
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

/** the slot rule itself (a planet's stage shown full-size, as the Moon is) */
const FULL = (p: AcPlace) => ({ ...AC_STAGES[p]!, figures: 'fullsize' as const, portraitOff: false });

describe('acPlan — a planet (the slot swap)', () => {
  it('portrait phone: the seat takes a floor tier, the vehicle a flying slot — 2 on the floor, 2 flying, the special one', () => {
    for (const p of PLANETS) {
      const plan = acPlan(FULL(p), ...PHONE, 20);
      expect(plan.slots.map((x) => x.role)).toEqual(['stand', 'stand', 'fly', 'fly', 'portrait']);
      expect(plan.things.map((t) => t.kind).sort()).toEqual(['mine', 'ride', 'seat']);
      expect(plan.portraitAt).not.toBeNull();
    }
  });
  it('the nearest member stays; the seat floats where the tier it took stood', () => {
    for (const p of PLANETS) {
      const st = FULL(p);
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
    // (Mercury and Mars since 2026-12-12: no landmark painted — their place floats, see below)
    for (const p of PLANETS.filter((x) => AC_STAGES[x]!.things!.mine[0] >= 0)) {
      const mine = acPlan(FULL(p), ...PHONE, 5).things.find((t) => t.kind === 'mine')!;
      expect(mine.aura).toBe(true);
      expect(mine.cx).toBeGreaterThan(0.05);
      expect(mine.cx).toBeLessThan(0.95);
    }
  });
  it('sideways (iPad): more members — up to 8, fewer where the portrait form is painted large — the things keep their spots', () => {
    for (const p of PLANETS) {
      const plan = acPlan(FULL(p), ...IPAD_WIDE, 20);
      expect(plan.wide).toBe(true);
      expect(plan.slots.length).toBeGreaterThanOrEqual(7);
      expect(plan.slots.length).toBeLessThanOrEqual(8);
      expect(plan.things.filter((t) => t.kind !== 'mine').length).toBe(2);
    }
  });
  it('sideways the portrait form is still on its painted place (where a form is shown: the Moon)', () => {
    expect(acPlan(moon, ...IPAD_WIDE, 20).portraitAt).not.toBeNull();
  });
  it('your place is a quiet tap area everywhere (no lit landmark); with no landmark it sits on your mini\'s spot (client 2026-12-16)', () => {
    for (const p of PLANETS) {
      const mine = acPlan(AC_STAGES[p]!, ...PHONE, 20).things.find((t) => t.kind === 'mine')!;
      expect(mine.quiet, p).toBe(true);
    }
    for (const p of ['mercury', 'mars'] as AcPlace[]) {
      const mine = acPlan(AC_STAGES[p]!, ...PHONE, 20).things.find((t) => t.kind === 'mine')!;
      expect(mine.cx).toBeCloseTo(AC_OWN_AT.cx, 2);
    }
  });
  it('the right-hand ones are mirrored to face the centre', () => {
    for (const p of PLANETS) for (const s of acPlan(FULL(p), ...PHONE, 20).slots) if (s.role !== 'portrait') expect(s.mirror).toBe(s.cx > 0.5);
  });
  it('acShownCount follows the phone plan', () => {
    expect(acShownCount(20, true, FULL('saturn'))).toBe(5);
    expect(acShownCount(20, true, moon)).toBe(7);
    expect(acShownCount(2, true, moon)).toBe(2);
  });
});

describe('acPlan — a crowd planet (client 2026-12-11: kororins, ships, riders, minis)', () => {
  it('each planet but the Moon has its figure mode: Saturn kororin (client 2026-12-12: Mercury jellyfish minis; 2026-12-14: Mars UFO minis), the rest minis', () => {
    expect(moon.figures ?? 'fullsize').toBe('fullsize');
    expect(AC_STAGES.saturn!.figures).toBe('kororin');
    // client 2026-12-14: Mars no longer the full-size riders on glowing discs — the ~2-head minis in their little UFOs, hovering
    expect(AC_STAGES.mars!.hover).toBeUndefined();
    expect(AC_STAGES.mars!.idle).toBe('hover');
    for (const p of ['mars', 'jupiter', 'venus', 'uranus', 'pluto', 'neptune'] as AcPlace[]) expect(AC_STAGES[p]!.figures).toBe('mini');
    // client 2026-12-16: Mercury's members ride a code-moved jellyfish (components/mercury/JellyFigure), a dedicated figure
    expect(AC_STAGES.mercury!.figures).toBe('dedicated');
    expect(AC_STAGES.mercury!.figAspect).toBeCloseTo(1 / 1.5, 3);
  });
  it('a phone shows more people than the full-size rule (at least 6), the things placed first, no mirroring', () => {
    for (const p of PLANETS) {
      const plan = acPlan(AC_STAGES[p]!, ...PHONE, 20);
      expect(plan.slots.length).toBeGreaterThanOrEqual(6);
      expect(plan.slots.length).toBeLessThanOrEqual(9);
      expect(plan.things.map((t) => t.kind).sort()).toEqual(['mine', 'ride', 'seat']);
      for (const s of plan.slots) if (s.role !== 'portrait') expect(s.mirror).toBe(false);
    }
  });
  it('no figure sits on the seat or the vehicle', () => {
    for (const p of PLANETS) {
      const plan = acPlan(AC_STAGES[p]!, ...PHONE, 20);
      for (const t of plan.things.filter((x) => !x.aura))
        for (const s of plan.slots)
          if (s.role !== 'portrait') {
            const cy = s.top + s.h / 2;
            expect(Math.abs(s.cx - t.cx) < t.h * 0.4 && Math.abs(cy - t.cy) < t.h * 0.4).toBe(false);
          }
    }
  });
  it('the ones that float use the sky; Saturn and Mercury stay on the floor', () => {
    expect(acPlan(AC_STAGES.jupiter!, ...PHONE, 20).slots.some((s) => s.role === 'fly')).toBe(true);
    expect(acPlan(AC_STAGES.saturn!, ...PHONE, 20).slots.some((s) => s.role === 'fly')).toBe(false);
    expect(acPlan(AC_STAGES.mercury!, ...PHONE, 20).slots.some((s) => s.role === 'fly')).toBe(false);
  });
  it('the first ones are the largest (near before far)', () => {
    for (const p of PLANETS) {
      const st = acPlan(AC_STAGES[p]!, ...PHONE, 20).slots.filter((s) => s.role === 'stand') as { h: number }[];
      expect(st[0].h).toBeGreaterThanOrEqual(st[st.length - 1].h);
    }
  });
  it('sideways: at least 5 (Mercury and Mars give room to their large portrait forms), up to 12', () => {
    for (const p of PLANETS) {
      const n = acPlan(AC_STAGES[p]!, ...IPAD_WIDE, 20).slots.length;
      expect(n).toBeGreaterThanOrEqual(5);
      expect(n).toBeLessThanOrEqual(12);
    }
  });
  it('no two crowd figures stand on the same spot', () => {
    for (const p of PLANETS) {
      const s = acPlan(AC_STAGES[p]!, ...PHONE, 20).slots.filter((x) => x.role !== 'portrait') as { cx: number; top: number; h: number }[];
      for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) { const m = Math.min(s[i].h, s[j].h); expect(Math.abs(s[i].cx - s[j].cx) < m * 0.5 && Math.abs(s[i].top - s[j].top) < m * 0.3).toBe(false); }
    }
  });
  it('few members: no portrait until there are 4 (a planet whose form is on)', () => {
    const on = { ...AC_STAGES.jupiter!, portraitOff: false };
    expect(acPlan(on, ...PHONE, 3).slots.map((s) => s.role)).not.toContain('portrait');
    expect(acPlan(on, ...PHONE, 5).slots.map((s) => s.role)).toContain('portrait');
  });
  it('client 2026-12-12: no portrait form on any planet but the Moon (phone and sideways)', () => {
    for (const p of PLANETS)
      for (const box of [PHONE, IPAD_WIDE]) {
        const plan = acPlan(AC_STAGES[p]!, box[0], box[1], 20);
        expect(plan.slots.map((s) => s.role)).not.toContain('portrait');
        expect(plan.portraitAt).toBeNull();
      }
    expect(acPlan(moon, ...PHONE, 20).slots.map((s) => s.role)).toContain('portrait');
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

describe('the seat and the vehicle sit at about the same spots on every planet (client 2026-12-11)', () => {
  it('portrait: the seat at the bottom left, the vehicle at the back left (client 2026-12-16, one layout)', () => {
    for (const [place, st] of Object.entries(AC_STAGES)) {
      if (!st?.things) continue;
      const plan = acPlan(st, 390, 844, 9);
      const seat = plan.things.find((t) => t.kind === 'seat')!;
      const ride = plan.things.find((t) => t.kind === 'ride')!;
      expect(Math.abs(seat.cx - AC_SEAT_AT.cx), place).toBeLessThan(0.15);
      // Saturn (client 2026-12-12): the bar stool stands ON the record floor, a little higher up toward the horizon
      expect(Math.abs(seat.cy - AC_SEAT_AT.cy), place).toBeLessThan(place === 'saturn' ? 0.09 : 0.06);
      expect(ride.cx, place).toBeLessThan(0.45);
      // Neptune (client 2026-12-12, B): the painting has its submarine higher in the sky on the left — the floating
      // vehicle sits right over it (never two submarines), still the same side of the sky
      expect(Math.abs(ride.cy - AC_RIDE_AT.cy), place).toBeLessThan(place === 'neptune' ? 0.2 : 0.15);
      // no member stands on them
      for (const sl of plan.slots) {
        if (sl.role === 'portrait') continue;
        const mid = sl.top + sl.h / 2;
        expect(Math.hypot(sl.cx - seat.cx, mid - seat.cy) > 0.05, `${place} seat`).toBe(true);
      }
    }
  });
});

describe('tagShifts — the crowd name tags never sit on each other', () => {
  it('a tag over another one moves up; apart ones stay', () => {
    expect(tagShifts([{ x: 100, y: 500, name: 'サーぽん' }, { x: 150, y: 500, name: 'ガリみ' }, { x: 320, y: 500, name: 'あや' }])).toEqual([0, 20, 0]);
  });
});

describe('client 2026-12-12 (本番：ドラッグで動かせなくなった): a dragged figure', () => {
  const slot = { role: 'stand' as const, tier: 1, cx: 0.5, top: 0.6, h: 0.2, mirror: false, z: 20 };
  it('higher on the floor is further and smaller, lower is nearer and larger', () => {
    const up = movedSlot(slot, 0, -100, 300, 400, 800);
    const down = movedSlot(slot, 0, 80, 300, 400, 800);
    expect(up.h).toBeLessThan(slot.h);
    expect(down.h).toBeGreaterThan(slot.h);
    expect(up.z).toBeLessThan(down.z);
    // the feet follow the finger
    expect((up.top + up.h) * 800).toBeCloseTo((slot.top + slot.h) * 800 - 100, 0);
  });
  it('never goes above the horizon or off the sides', () => {
    const far = movedSlot(slot, -900, -900, 300, 400, 800);
    expect((far.top + far.h) * 800).toBeGreaterThanOrEqual(310 - 0.5);
    expect(far.cx).toBeGreaterThanOrEqual(0.04);
  });
  it('a flyer moved down comes nearer (larger)', () => {
    const fly = { ...slot, role: 'fly' as const, top: 0.2, h: 0.08 };
    expect(movedSlot(fly, 0, 120, 300, 400, 800).h).toBeGreaterThan(fly.h);
  });
});

describe('one home layout on every planet (client 2026-12-16, design/spec/home-layout.md)', () => {
  const crowd = PLANETS;
  it('portrait: the seat is at the bottom left, the vehicle at the back left, on every planet', () => {
    for (const p of crowd) {
      const plan = acPlan(AC_STAGES[p]!, ...PHONE, 9, { own: true });
      const seat = plan.things.find((t) => t.kind === 'seat')!;
      const ride = plan.things.find((t) => t.kind === 'ride')!;
      expect(seat.cx, p).toBeLessThan(0.3);
      expect(seat.cy, p).toBeGreaterThan(0.76);
      expect(ride.cx, p).toBeLessThan(0.3);
      expect(ride.cy, p).toBeGreaterThan(0.4);
      expect(ride.cy, p).toBeLessThanOrEqual(0.5);
    }
  });
  it('sideways: the same, in the left corner and the left back', () => {
    for (const p of crowd) {
      const plan = acPlan(AC_STAGES[p]!, ...IPAD_WIDE, 9, { own: true });
      const seat = plan.things.find((t) => t.kind === 'seat')!;
      const ride = plan.things.find((t) => t.kind === 'ride')!;
      expect(seat.cx, p).toBeLessThan(0.45);
      expect(seat.cy, p).toBeGreaterThan(0.7);
      expect(ride.cx, p).toBeLessThan(0.45);
      expect(ride.cy, p).toBeLessThan(0.5);
    }
  });
  it('your own mini has one fixed spot in the middle front; nobody else stands on it', () => {
    for (const p of crowd) {
      for (const [W, H, spot] of [[...PHONE, AC_OWN_AT], [...IPAD_WIDE, AC_OWN_WIDE]] as const) {
        const plan = acPlan(AC_STAGES[p]!, W, H, 12, { own: true });
        expect(plan.own, p).toEqual(spot);
        for (const sl of plan.slots) {
          if (sl.role === 'portrait') continue;
          const near = Math.abs(sl.cx - spot.cx) < 0.12 && sl.top + sl.h > spot.feet - spot.h * 0.5 && sl.top < spot.feet;
          expect(near, `${p} ${W}x${H}`).toBe(false);
        }
      }
    }
  });
  it('without `own` the plan has no own spot (the Moon, the tests of before)', () => {
    expect(acPlan(AC_STAGES.saturn!, ...PHONE, 9).own).toBeNull();
    expect(acPlan(moon, ...PHONE, 9).own).toBeUndefined();
  });
  it('the own spot is clear of Bati\'s corner (the right 30 % at the bottom)', () => {
    expect(AC_OWN_AT.cx + AC_OWN_AT.h * 0.5).toBeLessThan(0.7);
    expect(AC_OWN_WIDE.cx + AC_OWN_WIDE.h * 0.5).toBeLessThan(0.8);
  });
});
