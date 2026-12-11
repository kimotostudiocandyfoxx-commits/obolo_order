import { describe, expect, it } from 'vitest';
import { acLayout, AC_MAX_SHOWN, poseSize } from './layout';
import { AC_STAGES, acStageFor } from './stages';
import { palmOf, SAMPLE_AC_PEOPLE } from './personas';

const moon = AC_STAGES.moon!;

describe('acLayout', () => {
  it('fills the floor first, three tiers of different sizes', () => {
    const s = acLayout(3, moon);
    expect(s.map((x) => x.role)).toEqual(['stand', 'stand', 'stand']);
    const hs = s.map((x) => (x.role === 'portrait' ? 0 : x.h));
    expect(hs[0]).toBeGreaterThan(hs[1]);
    expect(hs[1]).toBeGreaterThan(hs[2]);
  });
  it('never puts two of one size side by side', () => {
    const s = acLayout(7, moon).filter((x) => x.role !== 'portrait') as { h: number }[];
    expect(new Set(s.map((x) => x.h)).size).toBe(s.length);
  });
  it('the nearest is cut at the bottom; the others stand inside the box', () => {
    const [near, mid, far] = acLayout(3, moon) as { top: number; h: number }[];
    expect(near.top + near.h).toBeGreaterThan(1);
    expect(mid.top + mid.h).toBeLessThan(1);
    expect(far.top + far.h).toBeLessThan(mid.top + mid.h);
  });
  it('4 or more: the last is the portrait, the rest fly', () => {
    expect(acLayout(4, moon).map((x) => x.role)).toEqual(['stand', 'stand', 'stand', 'portrait']);
    expect(acLayout(6, moon).map((x) => x.role)).toEqual(['stand', 'stand', 'stand', 'fly', 'fly', 'portrait']);
    expect(acLayout(20, moon)).toHaveLength(AC_MAX_SHOWN);
  });
  it('no portrait: the 4th and on fly, one fewer shown', () => {
    expect(acLayout(4, moon, { portrait: false }).map((x) => x.role)).toEqual(['stand', 'stand', 'stand', 'fly']);
    expect(acLayout(20, moon, { portrait: false })).toHaveLength(AC_MAX_SHOWN - 1);
  });
  it('flyers keep away from the portrait, and the ones on the right are mirrored to face the centre', () => {
    for (const st of [moon, { portraitBox: { x: 0.6, y: 0.2, w: 0.35, h: 0.3 } }]) {
      const px = st.portraitBox.x + st.portraitBox.w / 2;
      for (const f of acLayout(7, st)) {
        if (f.role !== 'fly') continue;
        expect(Math.sign(f.cx - 0.5)).not.toBe(Math.sign(px - 0.5));
        expect(f.mirror).toBe(f.cx > 0.5);
      }
    }
  });
  it('the right-hand standers are mirrored, the left ones not', () => {
    for (const s of acLayout(3, moon)) if (s.role === 'stand') expect(s.mirror).toBe(s.cx > 0.5);
  });
});

describe('poseSize / palmOf', () => {
  it('a wide flyer is not drawn larger than its slot', () => {
    const a = poseSize({ role: 'fly', h: 0.2 }, 1.3, 400, 800);
    expect(a.h * a.w).toBeCloseTo(0.2 * 800 * 0.2 * 800 * 1, -2);
    expect(poseSize({ role: 'stand', h: 0.5 }, 0.6, 400, 800)).toEqual({ w: 240, h: 400 });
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
  it('the Moon is live; Jupiter only in the sample or with all; off turns every one off', () => {
    expect(acStageFor('moon')).not.toBeNull();
    expect(acStageFor('jupiter', false, undefined)).toBeNull();
    expect(acStageFor('jupiter', true, undefined)).not.toBeNull();
    expect(acStageFor('jupiter', false, 'all')).not.toBeNull();
    expect(acStageFor('moon', true, 'off')).toBeNull();
    expect(acStageFor('saturn', true, 'all')).toBeNull();
  });
});
