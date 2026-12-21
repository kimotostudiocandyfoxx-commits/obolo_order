import { describe, expect, it } from 'vitest';
import { createFolder, mockCollection } from '@/lib/moon3d/collectionModel';
import { LOCKED_TOAST, MOON, PLANET_SLOTS, adjacentIds, filterLibrary, selectable, settle, viewForPlanet } from './planetView';

const lib = mockCollection(5);
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
describe('planet strip', () => {
  it('eight slots: the Moon first, Jupiter and Mercury released, five locked with hidden names', () => {
    expect(PLANET_SLOTS.length).toBe(8); expect(PLANET_SLOTS[0].id).toBe(MOON); expect(PLANET_SLOTS.filter((p) => p.released).map((p) => p.id)).toEqual(['moon', 'jupiter', 'mercury']);
    expect(PLANET_SLOTS.filter((p) => !p.released).every((p) => p.nameJa === '？')).toBe(true); expect(LOCKED_TOAST).toBe('まだ いけないよ');
  });
  it('a locked planet is not selectable: the strip settles back on the last choice', () => {
    expect(selectable('jupiter')).toBe(true); expect(selectable('mars')).toBe(false); expect(selectable('nowhere')).toBe(false);
    expect(settle('mercury', 'jupiter')).toEqual({ id: 'mercury', locked: false }); expect(settle('saturn', 'jupiter')).toEqual({ id: 'jupiter', locked: true });
    expect(adjacentIds('jupiter')).toEqual(['moon', 'jupiter', 'mercury']); expect(adjacentIds('moon')).toEqual(['moon', 'jupiter']); expect(adjacentIds('venus')).toEqual(['mercury']);
  });
});
describe('planet views', () => {
  it('the Moon view is the standard arrangement with everything', () => {
    const rows = viewForPlanet(lib, MOON); expect(ids(rows)).toEqual(['made', 'collected', 'u-fav', 'u-sleep', 'u-3']); expect(filterLibrary(lib, MOON)).toBe(lib);
    expect(rows.find((r) => r.id === 'collected')!.items.length).toBe(81);
  });
  it('another planet shows only its own works, in the same arrangement', () => {
    const rows = viewForPlanet(lib, 'jupiter');
    for (const r of rows) for (const i of r.items) expect(i.kind === 'bundle' ? (i.members ?? []).every((m) => m.planet === 'jupiter') : i.planet === 'jupiter').toBe(true);
    expect(ids(rows).slice(0, 2)).toEqual(['made', 'collected']);
    const made = rows.find((r) => r.id === 'made')!; expect(made.items.some((i) => i.id === 'vb-t-sea')).toBe(true); expect(made.items.some((i) => i.id === 'vb-t-cat')).toBe(false); // the cat thread was made on the Moon
    expect(rows.find((r) => r.id === 'collected')!.items.every((i) => i.kind === 'art')).toBe(true);
    const merc = viewForPlanet(lib, 'mercury'); expect(merc.find((r) => r.id === 'collected')!.items.every((i) => i.kind === 'song')).toBe(true); expect(merc.find((r) => r.id === 'made')!.items.some((i) => i.id === 'vb-t-song')).toBe(true);
  });
  it('only folders that CONTAIN works of the planet are shown (no empty or dim folders)', () => {
    // u-sleep holds s7 (Mercury), a8, s12, m2 (Moon), o2, a30; u-3 holds o1 o5 a17 s18
    const j = ids(viewForPlanet(lib, 'jupiter')), m = viewForPlanet(lib, 'mercury');
    expect(j).toContain('u-fav'); expect(ids(m)).toContain('u-sleep'); expect(m.every((r) => !r.dim)).toBe(true);
    const only = createFolder(lib, 'からっぽ'); const withEmpty = viewForPlanet(only.lib, 'mercury'); expect(ids(withEmpty)).not.toContain(only.id);
    for (const r of viewForPlanet(only.lib, 'jupiter')) if (r.kind === 'user') expect(r.items.length).toBeGreaterThan(0);
  });
  it('edit mode shows every folder, the empty ones dimmed; a folder just created stays visible until the view changes', () => {
    const c = createFolder(lib, 'あたらしい'); const edit = viewForPlanet(c.lib, 'mercury', { edit: true });
    expect(ids(edit)).toContain(c.id); expect(edit.find((r) => r.id === c.id)!.dim).toBe(true); expect(edit.filter((r) => r.kind === 'user').length).toBe(c.lib.folders.filter((f) => f.kind === 'user').length);
    const fresh = viewForPlanet(c.lib, 'mercury', { fresh: c.id }); expect(ids(fresh)).toContain(c.id); expect(fresh.find((r) => r.id === c.id)!.dim).toBeUndefined();
    expect(ids(viewForPlanet(c.lib, 'mercury'))).not.toContain(c.id);
  });
  it('a bundle that loses members on a planet keeps the rest; a bundle with one left becomes that work', () => {
    const rows = viewForPlanet(lib, 'jupiter'); const fav = rows.find((r) => r.id === 'u-fav')!;
    expect(fav.items.every((i) => i.kind !== 'bundle' || (i.members?.length ?? 0) >= 2)).toBe(true);
  });
});

import { LOCKED_TITLE, PLANET_TITLES, titleFor } from './planetView';
describe('planet titles', () => {
  it('English main title in capitals, the Japanese name in kanji; locked slots show only the dotted mark', () => {
    expect(titleFor('moon')).toEqual({ en: 'MOON', ja: '月' }); expect(titleFor('jupiter')).toEqual({ en: 'JUPITER', ja: '木星' }); expect(titleFor('mercury')).toEqual({ en: 'MERCURY', ja: '水星' });
    expect(titleFor('saturn')).toEqual({ en: LOCKED_TITLE, ja: '' }); expect(PLANET_TITLES.saturn.en).toBe('SATURN');
    for (const p of PLANET_SLOTS) expect(PLANET_TITLES[p.id].en).toBe(PLANET_TITLES[p.id].en.toUpperCase());
  });
});

import { backdropUrl, coverUv, PLANET_IMAGES } from './planetView';
describe('flat backdrops', () => {
  it('portrait pictures for aspect < 0.8 (?bg=2 picks the second), the landscape one otherwise; a planet without a picture has none', () => {
    expect(backdropUrl('moon', 390 / 844)).toBe(PLANET_IMAGES.moon.port![0]); expect(backdropUrl('moon', 390 / 844, 2)).toBe(PLANET_IMAGES.moon.port![1]);
    expect(backdropUrl('jupiter', 820 / 1180)).toContain('JUPITER_2'); expect(backdropUrl('jupiter', 1180 / 820)).toBe(PLANET_IMAGES.jupiter.land); expect(backdropUrl('mercury', 0.79)).toContain('MERCURY'); expect(backdropUrl('mercury', 0.8)).toBe(PLANET_IMAGES.mercury.land);
    expect(backdropUrl('saturn', 0.5)).toBeNull();
  });
  it('cover-fit keeps the top of the picture (the hero) and fills the screen', () => {
    const a = coverUv(1.5, 390 / 844); expect(a.sy).toBe(1); expect(a.sx).toBeCloseTo((390 / 844) / 1.5); expect(a.ox).toBeCloseTo((1 - a.sx) * 0.5); expect(a.oy).toBe(0);
    const b = coverUv(2 / 3, 390 / 844); expect(b.sx).toBeCloseTo(390 / 844 / (2 / 3)); // a portrait picture on a phone: nearly the whole width
    const c = coverUv(0.5, 1.5); expect(c.sx).toBe(1); expect(c.sy).toBeCloseTo(0.5 / 1.5); expect(c.oy).toBeCloseTo(1 - c.sy); // v up: the top rows
  });
});
