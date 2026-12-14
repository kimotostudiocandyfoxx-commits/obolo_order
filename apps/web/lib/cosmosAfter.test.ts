import { describe, expect, it } from 'vitest';
import { AC_STAGES, acStageFor } from '@/lib/acHome/stages';
import { applyNewestReset, NEWEST_RESETS, NEWEST_SEEN_KEY, NEWEST_VERSION, setCosmosAfterHere } from './cosmosAfter';
import { marsFilmOn, ufo3dOn } from './player/marsFilm';
import { MARS_COURSE, MARS_COURSE_V, TRIP_PLANETS } from './player/trip';
import { newHomePlanets } from './planetHomes';
import { chapterSeed, HOME_PLANETS, isCosmosAfter, persona7On, pouchOn, POUCH_SWITCH_KEY } from '@obolo/shared';

/** a Storage-like map */
function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

/**
 * client 2026-12-14 (「コスモス後で遊んでるからそこに反映させて」): 〔コスモス後〕 = every finished part at its newest and on.
 * One row per gate: what 〔コスモス後〕 must get.
 */
describe('〔コスモス後〕 → every gate at its newest', () => {
  const story = chapterSeed('cosmos').flags;
  it('the account is marked', () => expect(isCosmosAfter(story)).toBe(true));
  it('Mars: 火星の旅 (the film mode, the one-film course) — not the old UFO chase', () => {
    expect(marsFilmOn('', null, undefined, true)).toBe(true);
    expect(TRIP_PLANETS.mars?.course).toBe(MARS_COURSE);
  });
  it('Mars: the traffic UFOs are the 3D model', () => expect(ufo3dOn('')).toBe(true));
  it('Mars: the course film is asked for under its version (no old film from a cache)', () => {
    for (const f of [MARS_COURSE.film, MARS_COURSE.hls, MARS_COURSE.poster, MARS_COURSE.end]) expect(f).toContain(`?v=${MARS_COURSE_V}`);
  });
  it('every planet shows the new home', () => expect(newHomePlanets({ all: undefined, only: undefined, except: undefined })).toEqual([...HOME_PLANETS]));
  it('every planet (and the Moon) has its live painted stage', () => {
    for (const p of Object.keys(AC_STAGES) as (keyof typeof AC_STAGES)[]) expect(acStageFor(p, false, undefined), p).not.toBeNull();
  });
  it('the Day 2 look is persona v7 (the start hood)', () => expect(persona7On({ tester: false, story }, 'off')).toBe(true));
  it('the pouch is on', () => {
    expect(story[POUCH_SWITCH_KEY]).toBe('1');
    expect(pouchOn({ tester: true, flag: story[POUCH_SWITCH_KEY] }, 'off')).toBe(true);
  });
});

describe('the newest reset of this browser', () => {
  it("drops the old per-device choices once: Mars film switched off, the pre-筆 chat style, the sample homes", () => {
    const s = mem({ 'obolo.marsFilm': '0', 'obolo.chatStyle': 'anime', 'obolo.acSample': '1', 'obolo.token': 't' });
    setCosmosAfterHere(true, s);
    expect(s.m.get('obolo.cosmosAfter')).toBe('1');
    expect(s.m.has('obolo.marsFilm')).toBe(false);
    expect(s.m.has('obolo.chatStyle')).toBe(false);
    expect(s.m.has('obolo.acSample')).toBe(false);
    expect(s.m.get('obolo.token')).toBe('t');
    expect(s.m.get(NEWEST_SEEN_KEY)).toBe(NEWEST_VERSION);
    // and now Mars reads the film mode on
    expect(marsFilmOn('', s.getItem('obolo.marsFilm'), undefined, true)).toBe(true);
  });
  it('keeps choices that are already the newest (筆, the film mode on)', () => {
    const s = mem({ 'obolo.marsFilm': '1', 'obolo.chatStyle': 'brush' });
    applyNewestReset(s);
    expect(s.m.get('obolo.marsFilm')).toBe('1');
    expect(s.m.get('obolo.chatStyle')).toBe('brush');
  });
  it('runs once per version: a tester may switch things off again afterwards to compare', () => {
    const s = mem();
    setCosmosAfterHere(true, s);
    s.setItem('obolo.marsFilm', '0');
    setCosmosAfterHere(true, s);
    expect(s.m.get('obolo.marsFilm')).toBe('0');
  });
  it('leaving 〔コスモス後〕 forgets the marker and the reset', () => {
    const s = mem();
    setCosmosAfterHere(true, s);
    setCosmosAfterHere(false, s);
    expect(s.m.has('obolo.cosmosAfter')).toBe(false);
    expect(s.m.has(NEWEST_SEEN_KEY)).toBe(false);
  });
  it('every reset key is an obolo.* key', () => {
    for (const [k] of NEWEST_RESETS) expect(k.startsWith('obolo.')).toBe(true);
  });
});
