import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chapterSeed, FAST_FORWARD_PLANETS, journeyStraightOn, JOURNEY_PAYMENT, nextJourneyDay, SKIPPED_DAYS } from '@obolo/shared';
import { DAY8_FAST, FAST_DAYS, FAST_DONE_FLAGS, fastSeconds, fastTimeline } from './fast';
import { FIRST_VISITS, firstVisitDue, firstVisitKey, firstVisitStoryKey } from './firstVisit';
import { STORIES } from './stories';
import { labelIndex, type Step } from './script';

const says = (steps: Step[]) => steps.flatMap((s) => (s.t === 'say' ? [`${s.who}「${s.text}」`] : []));
const scenes = (steps: Step[]) => [...new Set(steps.flatMap((s) => (s.t === 'scene' ? [s.id] : [])))];

describe('M-R460 / M-R461: the fast-forward day (M-FAST)', () => {
  it('days 8, 9 and 10 play it; 9 and 10 are skipped; it goes straight on to the Earth temple', () => {
    for (const d of [8, 9, 10]) expect(STORIES[d].steps).toBe(DAY8_FAST);
    expect(SKIPPED_DAYS).toEqual([9, 10]);
    expect(nextJourneyDay(8)).toBe(JOURNEY_PAYMENT);
    for (const d of [8, 9, 10]) expect(journeyStraightOn(d)).toBe(true);
    expect(journeyStraightOn(7)).toBe(false);
    // no countdown at its end (the same night)
    expect(DAY8_FAST.some((s) => s.t === 'countdown')).toBe(false);
    expect(DAY8_FAST[DAY8_FAST.length - 1]).toEqual({ t: 'end' });
  });
  it('the order: morning → the fast-forward → the three planets done → the 10th night', () => {
    expect(scenes(DAY8_FAST)).toEqual(['M-FAST-S001', 'M-FAST-S002', 'M-FAST-S003']);
    const fast = DAY8_FAST.findIndex((s) => s.t === 'fast');
    const night = DAY8_FAST.findIndex((s) => s.t === 'scene' && s.id === 'M-FAST-S003');
    expect(fast).toBeGreaterThan(0);
    const flags = DAY8_FAST.slice(fast, night).flatMap((s) => (s.t === 'set' ? [s.key] : []));
    expect(flags).toEqual([...FAST_DONE_FLAGS]);
    expect(FAST_FORWARD_PLANETS).toEqual(['pluto', 'neptune', 'uranus']);
  });
  it('the 10th night: Bluena on, MONBAN on the wall, a circle that will not cast, then the rocket home', () => {
    const night = DAY8_FAST.slice(DAY8_FAST.findIndex((s) => s.t === 'scene' && s.id === 'M-FAST-S003'));
    // no day numbers on screen (client 2026-11-28): the 10th night has no 〔10日目の夜〕 telop
    expect(night.some((s) => s.t === 'caption')).toBe(false);
    const labels = night.flatMap((s) => (s.t === 'action' ? [s.label] : []));
    expect(labels).toEqual(['Bluenaをつける', 'ロケットで地球に帰る']);
    expect(night.find((s) => s.t === 'cast')).toMatchObject({ magic: 'song', fizzle: true });
    const stills = night.flatMap((s) => (s.t === 'still' ? [s.image] : []));
    expect(stills).toEqual(expect.arrayContaining(['s/moon-bluena-light-1', 's/moon-wall-new', 's/moon-wall-monban']));
    // MONBAN speaks only from the screen (M-R477): right after it is up
    const screen = night.findIndex((s) => s.t === 'still' && s.image === 's/moon-wall-monban');
    expect(says(night.slice(screen, screen + 3))).toEqual(['MONBAN「……久しぶりだな…。」', 'MONBAN「……地球の神殿に…帰ってこい…。」']);
  });
  it('every picture is there', () => {
    for (const s of DAY8_FAST) if (s.t === 'still' || s.t === 'arrive') expect(existsSync(`public/onboarding/${s.image}.jpg`), s.image).toBe(true);
    // a cut is a story still, or the app's own art by its path (the newest homes, skies and figures: client 2026-12-11)
    const file = (img: string) => (img.startsWith('/') ? `public${img}` : `public/onboarding/${img}.jpg`);
    for (const p of Object.values(FAST_DAYS)) for (const c of p) for (const img of [c.image, ...(c.fig ? [c.fig] : [])]) expect(existsSync(file(img)), img).toBe(true);
  });
  it('the homes are the newest ones (the stage sets), not the old stills (client 2026-12-11)', () => {
    for (const p of Object.values(FAST_DAYS)) {
      const homes = p.filter((c) => c.set);
      expect(homes.length).toBeGreaterThan(0);
      for (const c of homes) expect(c.image).toBe(`/planets/home-set/${c.set}-p.webp`);
      expect(p.some((c) => /pluto-plain|neptune-town|uranus-field/.test(c.image))).toBe(false);
    }
  });
  it('the cuts: no evening (M-R489), no flashlight (M-R474), faster and faster (×2 … ×64)', () => {
    const all = Object.values(FAST_DAYS).flat();
    expect(all.some((c) => c.name.includes('夕方') || c.name.includes('懐中電灯'))).toBe(false);
    const t = fastTimeline();
    expect(t[0].s).toBeCloseTo(2.4);
    expect(t[t.length - 1].s).toBeLessThan(0.3);
    for (let k = 1; k < t.length; k++) expect(t[k].badge).toBeGreaterThanOrEqual(t[k - 1].badge);
    expect(t[0].badge).toBe(2);
    expect(t[t.length - 1].badge).toBe(64);
    // the script's flow names, in order, for each planet
    expect(FAST_DAYS.pluto.map((c) => c.name).slice(0, 4)).toEqual(['8日目', 'ロケット', '宇宙', '冥王星']);
    expect(FAST_DAYS.neptune[0].name).toBe('9日目');
    expect(FAST_DAYS.uranus[0].name).toBe('10日目');
    // short enough to stay a gag (well under a minute and a half)
    expect(fastSeconds()).toBeLessThan(90);
  });
});

describe('M-R460: the three planets’ scenes are their first visits after joining', () => {
  it('S001–S003 only, no oshi telop, no magic learned, ends with the seen flag', () => {
    for (const [p, steps] of Object.entries(FIRST_VISITS)) {
      const tag = p.toUpperCase();
      expect(scenes(steps).filter((id) => id.startsWith('M-'))).toEqual([1, 2, 3].map((n) => `M-${tag}-S00${n}`));
      expect(steps.some((s) => s.t === 'caption' && s.text.includes('推しになった'))).toBe(false);
      expect(steps.some((s) => s.t === 'spellbook')).toBe(false);
      expect(steps.some((s) => s.t === 'countdown')).toBe(false);
      expect(steps.some((s) => s.t === 'set' && s.key === firstVisitKey(p as 'pluto'))).toBe(true);
      expect(steps[steps.length - 1]).toEqual({ t: 'end' });
      for (const s of steps) {
        if (s.t === 'goto') expect(() => labelIndex(steps, s.id)).not.toThrow();
        if (s.t === 'branch') for (const l of [...Object.values(s.cases), s.otherwise]) expect(() => labelIndex(steps, l)).not.toThrow();
        if (s.t === 'choice') for (const o of s.options) if (o.goto) expect(() => labelIndex(steps, o.goto!)).not.toThrow();
        if (s.t === 'cast' && s.cancel) expect(() => labelIndex(steps, s.cancel!)).not.toThrow();
        if (s.t === 'still' || s.t === 'arrive') expect(existsSync(`public/onboarding/${s.image}.jpg`), s.image).toBe(true);
      }
      // the 錬成陣, not 〔使う〕〔やめる〕 (M-R454)
      expect(steps.some((s) => s.t === 'cast')).toBe(true);
      expect(steps.some((s) => s.t === 'choice' && s.options.some((o) => o.label === '使う'))).toBe(false);
    }
  });
  it('plays for an Obolo Order who has not seen it, once', () => {
    const fast = { 'd8.f_m_fast_done': 'true' };
    expect(firstVisitDue('pluto', { ordered: true, story: fast })).toBe(true);
    expect(firstVisitDue('pluto', { ordered: true, story: { 'd10.f_m_fast_done': 'true' } })).toBe(true);
    expect(firstVisitDue('pluto', { ordered: false, story: fast })).toBe(false);
    expect(firstVisitDue('pluto', { ordered: true, story: { ...fast, [firstVisitStoryKey('pluto')]: 'true' } })).toBe(false);
    // 〔コスモス後〕 (client 2026-12-13): no story at all — the seed's flags, and the marker alone
    const cosmos = chapterSeed('cosmos').flags;
    for (const p of ['pluto', 'neptune', 'uranus'] as const) {
      expect(firstVisitDue(p, { ordered: true, story: cosmos })).toBe(false);
      expect(firstVisitDue(p, { ordered: true, story: { ...fast, 'sys.cosmos': 'true' } })).toBe(false);
    }
    // joined before the fast-forward: the old days 8–10 (or LAP2) already played the planets' scenes
    expect(firstVisitDue('pluto', { ordered: true, story: {} })).toBe(false);
    expect(firstVisitDue('pluto', { ordered: true, story: { 'd8.f_m_pluto_done': 'true' } })).toBe(false);
    // on day 9 when the fast-forward shipped: Pluto's old day was played (d8), the fast-forward on day 9
    const mixed = { 'd8.f_m_pluto_done': 'true', 'd9.f_m_fast_done': 'true', 'd9.f_m_pluto_done': 'true', 'd9.f_m_neptune_done': 'true', 'd9.f_m_uranus_done': 'true' };
    expect(firstVisitDue('pluto', { ordered: true, story: mixed })).toBe(false);
    expect(firstVisitDue('neptune', { ordered: true, story: mixed })).toBe(true);
    expect(firstVisitStoryKey('neptune')).toBe('sys.f_m_neptune_firstvisit_seen');
  });
});
