import { describe, expect, it } from 'vitest';
import { historyLine, isShort, manaText, settleLines, type ManaHistoryItem } from './mana';

const row = (o: Partial<ManaHistoryItem>): ManaHistoryItem => ({ at: 1, reason: 'settle', bucket: 'gift', deltaTenths: -57, balanceAfterTenths: 823, purpose: 'avatar_figure', ...o });

describe('mana text and the price card rules (stage 6A)', () => {
  it('whole mana with at most one decimal', () => { expect(manaText(880)).toBe('88'); expect(manaText(823)).toBe('82.3'); expect(manaText(0)).toBe('0'); });
  it('short = billing open and the maximum is not covered; billing closed or covered is never short', () => {
    expect(isShort({ open: true, enough: false })).toBe(true);
    expect(isShort({ open: true, enough: true })).toBe(false);
    expect(isShort({ open: false, enough: false })).toBe(false);
    expect(isShort(null)).toBe(false);
  });
  it('a settle line shows the real charge, what went back (held maximum - charge) and the balance after', () => {
    const l = settleLines([row({}), row({ at: 2, purpose: 'avatar_head', deltaTenths: -653, balanceAfterTenths: 170 }), row({ at: 3, reason: 'invite_gift', deltaTenths: 880, balanceAfterTenths: 880 })], { figure: 120, head: 680 });
    expect(l).toHaveLength(2);
    expect(l[0]).toMatchObject({ label: 'アバター（絵）', chargedTenths: 57, backTenths: 63, balanceAfterTenths: 823 });
    expect(l[1]).toMatchObject({ label: 'アバター（3D）', chargedTenths: 653, backTenths: 27, balanceAfterTenths: 170 });
  });
  it('without a known maximum the "back" figure is left out, a hold is never a line', () => {
    expect(settleLines([row({})], { figure: 0, head: 0 })[0].backTenths).toBeNull();
    expect(settleLines([row({ reason: 'hold', deltaTenths: -120 })], { figure: 120, head: 680 })).toEqual([]);
  });
  it('history words stay simple', () => { expect(historyLine(row({}))).toBe('アバター（絵） −5.7'); expect(historyLine(row({ reason: 'invite_gift', deltaTenths: 880 }))).toBe('しょうたいの ギフト ＋88'); });
});
