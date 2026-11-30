import { BLUENA_SEND_WORDS, type BluenaSendable } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { castWorkId } from '@/lib/planetTemplate/castWorks';
import { KEEP_LABEL } from '@/lib/planetTemplate/castChoices';
import { DAY3_BEFORE, DAY3_NEW_HOME, D3_BLUENA_SAVE } from '@/lib/onboarding/day3';
import { castKeptRows, keptRows } from './kept';

const W = '11111111-1111-4111-8111-111111111111';
const member = (ok: boolean, savedAt: string): BluenaSendable => ({ kind: 'saturn_post', id: W, card: { kind: 'kororin', title: '', text: 'やあ', refId: W, by: 'ミナト' }, savedAt, ok });

describe('M-R360 〔Bluenaにしまう〕 / 〔Bluenaから送る〕', () => {
  it('the planets keep someone’s work with 〔Bluenaにしまう〕 (no ☆)', () => {
    expect(KEEP_LABEL.keep).toBe('Bluenaにしまう');
    expect(BLUENA_SEND_WORDS.button).toBe('Bluenaから送る');
  });

  it('the residents’ kept works become cards with whose work it is, with full URLs', () => {
    const rows = castKeptRows({ unoshi: [], saved: [{ id: castWorkId('kimorin', 'saturn'), savedAt: '2026-11-29T10:00:00Z' }, { id: 'nope', savedAt: '2026-11-29T09:00:00Z' }] }, 'https://obolo.example');
    expect(rows).toHaveLength(1);
    const r = rows[0];
    expect(r.from === 'cast' && r.card.kind).toBe('kororin');
    expect(r.from === 'cast' && r.card.url?.startsWith('https://obolo.example/planets/cast/')).toBe(true);
    expect(r.from === 'cast' && r.card.text).toContain('の作品');
  });

  it('members’ works keep the server’s word on whether this ダチ may see them; newest first', () => {
    const rows = keptRows([member(false, '2026-11-29T08:00:00Z')], { unoshi: [], saved: [{ id: castWorkId('kimorin', 'jupiter'), savedAt: '2026-11-29T10:00:00Z' }] }, 'https://o.example');
    expect(rows.map((r) => [r.from, r.ok])).toEqual([
      ['cast', true],
      ['member', false],
    ]);
  });

  it('day 3: the first stranger’s kororin on Saturn — {bati}’s hint once, [save / none] as f_d04_bluena_save', () => {
    // M-R366: the light day 3 (DAY3_NEW_HOME) has no words on Saturn — only the long day of before asks it
    for (const d of [DAY3_BEFORE]) {
      const home = d.findIndex((s) => s.t === 'home' && s.planet === 'saturn' && s.place === 'takoyaki');
      expect(d.slice(home + 1, home + 1 + D3_BLUENA_SAVE.length)).toEqual(D3_BLUENA_SAVE);
    }
    const sets = D3_BLUENA_SAVE.flatMap((s) => (s.t === 'set' ? [`${s.key}=${s.value}`] : []));
    expect(sets).toEqual(['f_d04_bluena_save=save', 'f_d04_bluena_save=none']);
    const choice = D3_BLUENA_SAVE.find((s) => s.t === 'choice');
    expect(choice?.t === 'choice' && choice.options.map((o) => o.label)).toEqual(['Bluenaにしまう', '押さずに進む']);
  });
});
