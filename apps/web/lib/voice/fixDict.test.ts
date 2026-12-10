import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freeCandidates } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { fixDictOf, loadFixDict } from './fixDict';

const FILE = join(__dirname, '../../public/dict/homophones.json');

describe('the in-app homophone dictionary (client 2026-12-10)', () => {
  const table = (JSON.parse(readFileSync(FILE, 'utf8')) as { r: Record<string, string[]> }).r;
  const d = fixDictOf(table);
  it('has the everyday homophones, the common one near the front', () => {
    expect(d.wordsOf('はし').slice(0, 4)).toEqual(expect.arrayContaining(['橋', '箸']));
    expect(d.wordsOf('きょう')).toContain('今日');
    expect(d.wordsOf('あつい')).toEqual(expect.arrayContaining(['熱い', '暑い', '厚い']));
  });
  it('finds a kanji word’s reading, so 橋 offers 箸 and はし / ハシ', () => {
    expect(d.readingsOf('橋')).toContain('はし');
    const c = freeCandidates('橋', { readingsOf: d.readingsOf, wordsOf: d.wordsOf, max: 12 });
    expect(c).toEqual(expect.arrayContaining(['箸', 'はし', 'ハシ']));
    expect(c).not.toContain('橋');
  });
  it('stays small (a few MB at most)', () => {
    expect(readFileSync(FILE).length).toBeLessThan(5_000_000);
  });
  it('a failed fetch leaves an empty dictionary (tried again next time)', async () => {
    const e = await loadFixDict((async () => ({ ok: false, status: 503 })) as unknown as typeof fetch);
    expect(e.wordsOf('はし')).toEqual([]);
  });
});
