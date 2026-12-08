import { describe, expect, it } from 'vitest';
import { estimatedLyricTimes } from './lyrics';

/** Client 2026-12-08 (R59): a song with no timed lines kept still shows its words while it plays */
describe('estimatedLyricTimes', () => {
  const sheet = {
    blocks: [
      { section: 'intro' as const, hints: [], lines: [] },
      { section: 'verse' as const, hints: [], lines: ['よるのステップ', 'あおいライトが'] },
      { section: 'chorus' as const, hints: [], lines: ['ひかりのなかへ'] },
      { section: 'outro' as const, hints: [], lines: [] },
    ],
  };
  it('spreads every sung line over the song, in order, after an intro', () => {
    const l = estimatedLyricTimes(sheet, 60);
    expect(l.map((x) => x.text)).toEqual(['よるのステップ', 'あおいライトが', 'ひかりのなかへ']);
    expect(l[0].t).toBeGreaterThan(4);
    for (let i = 1; i < l.length; i++) expect(l[i].t).toBeGreaterThan(l[i - 1].t);
    expect(l[l.length - 1].end).toBeLessThanOrEqual(60);
    expect(l[2].chorus).toBe(true);
  });
  it('nothing sung, or no sheet: no lines', () => {
    expect(estimatedLyricTimes(null, 60)).toEqual([]);
    expect(estimatedLyricTimes({ blocks: [{ section: 'intro', hints: [], lines: [] }] }, 60)).toEqual([]);
  });
  it('an unknown length counts as 60 s', () => {
    const l = estimatedLyricTimes(sheet, null);
    expect(l[l.length - 1].end).toBeLessThanOrEqual(60);
    expect(l[l.length - 1].end).toBeGreaterThan(40);
  });
});
