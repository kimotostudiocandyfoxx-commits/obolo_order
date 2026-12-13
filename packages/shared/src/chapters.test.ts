import { describe, expect, it } from 'vitest';
import { CHAPTERS, CHAPTER_COUNT, chapterOf, chapterOfJourneyDay, chapterSeed, COSMOS_AFTER_KEY, isCosmosAfter, opensBefore, sceneChapter } from './chapters';
import { HALF_SCENES, HALF_STEPS } from './halfMoon';
import { JOURNEY_DONE } from './journey';

describe('the 24 chapters (client 2026-12-11)', () => {
  it('are numbered 1…24 once each, three arcs', () => {
    expect(CHAPTER_COUNT).toBe(24);
    expect(CHAPTERS.map((c) => c.n)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(CHAPTERS.filter((c) => c.arc === 'first').map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(CHAPTERS.filter((c) => c.arc === 'half').map((c) => c.n)).toEqual([9, 10, 11, 12, 13, 14, 15, 16]);
    expect(CHAPTERS.filter((c) => c.status === 'not_yet').map((c) => c.n)).toEqual([17, 18, 19, 20, 21, 22, 23, 24]);
  });

  it('maps journey days: 1–7 the same, 8–11 one chapter', () => {
    expect([1, 2, 7, 8, 9, 10, 11].map(chapterOfJourneyDay)).toEqual([1, 2, 7, 8, 8, 8, 8]);
  });

  it('places an account', () => {
    expect(chapterOf({ journeyDay: 3 })).toBe(3);
    expect(chapterOf({ journeyDay: 11 })).toBe(8);
    expect(chapterOf({ journeyDay: JOURNEY_DONE, orderedAt: null })).toBe(8);
    expect(chapterOf({ journeyDay: JOURNEY_DONE, orderedAt: '2026-12-01', halfStep: 0 })).toBe(9);
    expect(chapterOf({ journeyDay: JOURNEY_DONE, orderedAt: '2026-12-01', halfStep: 3 })).toBe(12);
    expect(chapterOf({ journeyDay: JOURNEY_DONE, orderedAt: '2026-12-01', halfStep: HALF_STEPS })).toBe(17);
  });

  it('puts every half-moon scene in a chapter, and the first trip by prefix', () => {
    for (const s of HALF_SCENES) expect(sceneChapter(s)).not.toBeNull();
    expect(sceneChapter('D04-S003')).toBe(3);
    expect(sceneChapter('D07V-S003')).toBe(7);
    expect(sceneChapter('D07-S007')).toBe(6);
    expect(sceneChapter('M-FAST-S002')).toBe(8);
    expect(sceneChapter('M-END-S001')).toBe(8);
    expect(sceneChapter('SYS-S004')).toBeNull();
  });

  it('seeds as if played up to just before the chapter', () => {
    expect(chapterSeed(1)).toMatchObject({ journeyDay: 1, ordered: false, bati: false, halfStep: 0 });
    expect(chapterSeed(3)).toMatchObject({ journeyDay: 3, bati: true });
    expect(chapterSeed(5).flags['d4.f_spellbook']).toBe('true');
    expect(chapterSeed(5).flags['d5.f_bluena']).toBeUndefined();
    // the values the story itself saves, so later branches read them as a played day leaves them
    expect(chapterSeed(2).flags).toMatchObject({ 'd1.choice1': '行きたい', 'd1.f_d01_ticket': '切符を受け取る' });
    expect(chapterSeed(3).flags['d2.f_egg']).toBe('moon');
    expect(chapterSeed(6).flags).toMatchObject({ 'd4.f_d05_art': 'made', 'd5.f_d06_song': 'made', 'd5.f_d06_jacket': 'd05art' });
    expect(chapterSeed(9)).toMatchObject({ journeyDay: JOURNEY_DONE, ordered: true, bati2: false, halfStep: 0 });
    expect(chapterSeed(12)).toMatchObject({ bati2: true, halfStep: 3 });
    expect(chapterSeed('cosmos')).toMatchObject({ ordered: true, bati2: true, halfStep: HALF_STEPS, rank: 'half' });
  });

  it('〔コスモス後〕 (client 2026-12-13): marked, no first visits left to play, the pouch on; no chapter carries the mark', () => {
    const f = chapterSeed('cosmos').flags;
    expect(isCosmosAfter(f)).toBe(true);
    expect(f[COSMOS_AFTER_KEY]).toBe('true');
    for (const p of ['pluto', 'neptune', 'uranus']) expect(f[`sys.f_m_${p}_firstvisit_seen`]).toBe('true');
    expect(f['sys.pouch']).toBe('1');
    for (let n = 1; n <= 16; n++) expect(isCosmosAfter(chapterSeed(n).flags)).toBe(false);
    expect(isCosmosAfter(undefined)).toBe(false);
  });

  it('lists what is open before a chapter', () => {
    expect(opensBefore(1)).toEqual([]);
    expect(opensBefore(4)).toContain('バティ（1体目）');
    expect(opensBefore(9)).toContain('Obolo Order（エクリプス）');
  });
});
