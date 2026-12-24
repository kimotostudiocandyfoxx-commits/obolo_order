import { describe, expect, it } from 'vitest';
import { manaCsv, type AdminMana } from './admin';

const row = (o: Partial<AdminMana['rows'][number]>): AdminMana['rows'][number] => ({ at: '2026-01-05T03:04:00.000Z', reason: 'operator_grant', purpose: null, deltaTenths: 50, balanceAfterTenths: 930, returnedTenths: 0, capped: false, buckets: {}, note: null, txId: 't', ...o });

describe('the operator CSV of one member (made in the browser)', () => {
  it('a header and one line per row; notes with commas / quotes / newlines are quoted', () => {
    const t = manaCsv([row({ note: 'おわび, ごめんね' }), row({ reason: 'settle', purpose: 'avatar_figure', deltaTenths: -57, note: 'say "hi"\nnext', capped: true })]);
    const lines = t.split('\n');
    expect(lines[0]).toBe('at,reason,purpose,delta_tenths,balance_after_tenths,returned_tenths,capped,note');
    expect(lines[1]).toBe('2026-01-05T03:04:00.000Z,operator_grant,,50,930,0,0,"おわび, ごめんね"');
    expect(t).toContain('"say ""hi""\nnext"');
    expect(t.endsWith('\n')).toBe(true);
  });
  it('an empty member is just the header', () => { expect(manaCsv([])).toBe('at,reason,purpose,delta_tenths,balance_after_tenths,returned_tenths,capped,note\n'); });
});
