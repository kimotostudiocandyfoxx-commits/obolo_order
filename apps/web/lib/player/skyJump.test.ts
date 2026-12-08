import { describe, expect, it } from 'vitest';
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { HANDOFF_MS, LIFT, WORLD, barShift, carried, coveredAt, findPlaces, isHandoff, keepMarked, landedPeople, layoutPlaces, markHandoff, newFlight, phaseAfter, phaseLength, placeUnder, placeWords, runSavers, saveOnHandoff, stepFlight, SKY_JUMP } from './skyJump';

describe('carrying on after a landing', () => {
  it('marks the hand-off for a moment only, so a real close still stops the beat', () => {
    const carry: Record<string, unknown> = {};
    expect(isHandoff(carry, 1000)).toBe(false);
    markHandoff(carry, 1000);
    expect(isHandoff(carry, 1000)).toBe(true);
    expect(isHandoff(carry, 1000 + HANDOFF_MS - 1)).toBe(true);
    expect(isHandoff(carry, 1000 + HANDOFF_MS)).toBe(false);
    expect(isHandoff(null)).toBe(false);
  });
  it('reads a ride’s saved state, or the fallback', () => {
    const carry: Record<string, unknown> = { dive: { y: 40 } };
    expect(carried(carry, 'dive', { y: 0 })).toEqual({ y: 40 });
    expect(carried(carry, 'walk', 3)).toBe(3);
    expect(carried(undefined, 'walk', 3)).toBe(3);
  });
  it('moves a beat-locked ride’s clock by whole bars (so it stays on the beat and does not jump ahead)', () => {
    expect(barShift(0, 2)).toBe(0);
    expect(barShift(0.3, 2)).toBe(2);
    expect(barShift(4, 2)).toBe(4);
    expect(barShift(4.01, 2)).toBe(6);
    expect(barShift(5, 0)).toBe(0);
  });
  it('keeps what was played / met by id in the new list', () => {
    expect(keepMarked(['b', 'z'], ['a', 'b', 'c'])).toEqual([1]);
    expect(keepMarked(new Set(['a', 'c']), ['c', 'x', 'a'])).toEqual([0, 2]);
  });
});

const cont = (key: string, name: string, tags: string[] = []) => ({ key, name, tags, pictures: { sky: `/s/${key}.webp`, land: `/l/${key}.webp`, shore: null } });
const work = (id: string, author: string, name = author): HomeWork =>
  ({ id, kind: 'book', author: { id: author, name }, rel: 'other', text: '', url: null, flownAt: `2026-12-0${id.length}T00:00:00Z` }) as unknown as HomeWork;
const person = (id: string, works: HomeWork[] = []): HomePerson => ({ id, name: id, rel: 'dachi' as HomePerson['rel'], figure: `/f/${id}`, sprite: '', face: null, works });

describe('the jump’s phases', () => {
  it('lifts off, waits in the sky for a choice, and ends after landing or going back', () => {
    expect(phaseAfter('lift')).toBe('sky');
    expect(phaseAfter('sky')).toBe('sky');
    expect(phaseAfter('land')).toBe('idle');
    expect(phaseAfter('back')).toBe('idle');
    expect(phaseLength('sky')).toBe(Infinity);
    expect(phaseLength('lift')).toBe(SKY_JUMP.lift);
  });
  it('is short with reduced motion, and the ride is covered before the lift-off ends', () => {
    expect(phaseLength('lift', true)).toBeLessThan(1);
    expect(phaseLength('land', true)).toBeLessThan(1);
    expect(coveredAt()).toBeLessThan(SKY_JUMP.lift);
    expect(coveredAt(true)).toBeLessThan(SKY_JUMP.calmLift);
  });
  it('every planet has its own lift-off and vehicle', () => {
    const kinds = Object.values(LIFT).map((l) => l.kind);
    expect(new Set(kinds).size).toBe(8);
    for (const l of Object.values(LIFT)) expect(l.ride).toMatch(/home-objects\/\w+-ride\.webp$/);
  });
});

describe('the sky map', () => {
  const places = layoutPlaces([cont('a', '恋の庭の書架', ['恋愛']), cont('b', 'SFの天文台', ['SF']), cont('c', '地下のこわい書庫', ['ホラー', '恋愛']), cont('d', 'ファンタジーの塔', ['ファンタジー'])]);
  it('lays the places out inside the world, apart from each other', () => {
    expect(places).toHaveLength(4);
    for (const p of places) {
      expect(p.x).toBeGreaterThan(0.1);
      expect(p.x).toBeLessThan(0.9);
      expect(p.y).toBeGreaterThan(0.1);
      expect(p.y).toBeLessThan(0.9);
    }
    for (let i = 0; i < places.length; i++)
      for (let j = i + 1; j < places.length; j++) expect(Math.hypot((places[i].x - places[j].x) * WORLD.w, (places[i].y - places[j].y) * WORLD.h)).toBeGreaterThan(0.18);
  });
  it('finds the place under the ring, and none over the open sky', () => {
    const p = places[1];
    expect(placeUnder(places, p.x, p.y, 800)?.key).toBe(p.key);
    expect(placeUnder(places, 0.02, 0.02, 800)).toBeNull();
  });
  it('steers floaty: a push moves you, letting go drifts to a stop, a target is reached by itself', () => {
    let f = newFlight();
    for (let i = 0; i < 30; i++) f = stepFlight(f, { x: 1, y: 0 }, 1 / 60);
    expect(f.x).toBeGreaterThan(0.5);
    for (let i = 0; i < 240; i++) f = stepFlight(f, { x: 0, y: 0 }, 1 / 60);
    expect(Math.hypot(f.vx, f.vy)).toBeLessThan(0.01);
    const to = { x: 0.2, y: 0.3 };
    for (let i = 0; i < 600; i++) f = stepFlight(f, { x: 0, y: 0 }, 1 / 60, to);
    expect(Math.hypot(f.x - to.x, f.y - to.y)).toBeLessThan(0.02);
  });
  it('Bati’s word finds places by name or genre; the chips are the most shared genres', () => {
    expect(findPlaces(places, 'ホラー').map((p) => p.key)).toEqual(['c']);
    expect(findPlaces(places, '恋愛').map((p) => p.key).sort()).toEqual(['a', 'c']);
    expect(findPlaces(places, '天文台')[0].key).toBe('b');
    expect(findPlaces(places, 'ない言葉')).toEqual([]);
    expect(placeWords(places, 2)[0]).toBe('恋愛');
  });
});

describe('the hand-off after landing', () => {
  it('the place’s people come first, then everyone the ride had (none twice, their own record kept)', () => {
    const before = [person('x'), person('y', [work('w1', 'y')]), person('z')];
    const r = landedPeople('pluto', [work('n1', 'new', 'しんいり'), work('n22', 'y')], before);
    expect(r.found).toBe(2);
    // the newest work there first (y's n22 is newer than n1)
    expect(r.people.map((p) => p.id)).toEqual(['y', 'new', 'x', 'z']);
    // y is the ride's own record, not rebuilt from the landing's works
    expect(r.people[0]).toBe(before[1]);
    expect(r.people[1].name).toBe('しんいり');
  });
  it('a place with no works keeps the ride as it was', () => {
    const before = [person('x'), person('y')];
    const r = landedPeople('mars', [], before);
    expect(r.found).toBe(0);
    expect(r.people.map((p) => p.id)).toEqual(['x', 'y']);
  });
});

describe('saving before the swap (the new mount reads while it renders, before the old clean-up)', () => {
  it('runs every ride saver just before the hand-off, so the next mount reads fresh state', () => {
    const carry: Record<string, unknown> = {};
    let x = 1;
    saveOnHandoff(carry, 'marsChase', () => {
      carry.marsChase = { x };
    });
    x = 7;
    expect(carry.marsChase).toBeUndefined();
    runSavers(carry);
    expect(carried(carry, 'marsChase', null)).toEqual({ x: 7 });
  });
  it('a newer saver of the same ride replaces the old one, and a failing saver does not stop the rest', () => {
    const carry: Record<string, unknown> = {};
    saveOnHandoff(carry, 'a', () => {
      throw new Error('gone');
    });
    saveOnHandoff(carry, 'b', () => {
      carry.b = 1;
    });
    saveOnHandoff(carry, 'b', () => {
      carry.b = 2;
    });
    runSavers(carry);
    expect(carry.b).toBe(2);
  });
});
