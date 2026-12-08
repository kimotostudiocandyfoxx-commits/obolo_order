import { describe, expect, it } from 'vitest';
import { COMIC_CUTS, comicCutOf } from './comicCut';

describe('the comic cut-in: six manga devices', () => {
  it('a shock gets a gloomy device, a laugh a bright one', () => {
    for (let k = 0; k < 20; k++) expect(['gaan', 'zoomin', 'focus']).toContain(comicCutOf('shock', () => (k * 0.13) % 1));
    for (let k = 0; k < 20; k++) expect(['pop', 'panel', 'split', 'focus']).toContain(comicCutOf('laugh', () => (k * 0.17) % 1));
  });
  it('never the same device twice in a row for a mood', () => {
    let last = '';
    for (let k = 0; k < 30; k++) {
      const c = comicCutOf('laugh', () => ((k * 7919) % 1000) / 1000);
      expect(c).not.toBe(last);
      last = c;
    }
  });
  it('every device it can pick is drawn', () => {
    for (const m of ['shock', 'fail', 'angry', 'awkward', 'laugh', 'surprise', 'joy'] as const) for (let k = 0; k < 10; k++) expect(COMIC_CUTS).toContain(comicCutOf(m, () => k / 10));
  });
});
