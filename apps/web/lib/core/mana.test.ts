import { describe, expect, it } from 'vitest';
import { amountText, bannerFor, dateJa, dateTimeShort, expiryLine, expiryNote, historyLine, isShort, manaText, reasonJa, rowView, settleLines, type ExpiryInfo, type ManaHistoryItem } from './mana';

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
  it('history words stay simple', () => { expect(historyLine(row({}))).toBe('アバターを つくった（絵） −5.7'); expect(historyLine(row({ reason: 'invite_gift', deltaTenths: 880 }))).toBe('しょうたいで もらった ＋88'); });
});

// 2026-01-05 12:04 in Japan = 03:04 UTC
const AT = Date.UTC(2026, 0, 5, 3, 4);
describe('the mana history screen words (stage 6A-2)', () => {
  it('reasons in simple Japanese; avatar parts; failed job; expiry', () => {
    expect(reasonJa({ reason: 'invite_gift' })).toBe('しょうたいで もらった');
    expect(reasonJa({ reason: 'operator_grant' })).toBe('うんえいから もらった');
    expect(reasonJa({ reason: 'gem_purchase' })).toBe('かった');
    expect(reasonJa({ reason: 'settle', purpose: 'avatar_figure' })).toBe('アバターを つくった（絵）');
    expect(reasonJa({ reason: 'settle', purpose: 'avatar_head' })).toBe('アバターを つくった（3D）');
    expect(reasonJa({ reason: 'hold_release', purpose: 'avatar_head' })).toBe('つくれなかった（もどった）');
    expect(reasonJa({ reason: 'expire' })).toBe('なくなった');
    expect(reasonJa({ reason: 'something_new' })).toBe('マナの うごき');
  });
  it('no jargon in any word the member can see', () => {
    for (const r of ['invite_gift', 'operator_grant', 'gem_purchase', 'settle', 'hold_release', 'making', 'storage', 'work_purchase', 'expire', 'order_refund']) expect(reasonJa({ reason: r, purpose: 'avatar_head' })).not.toMatch(/ledger|bucket|lot|hold|settle/i);
  });
  it('amounts and Japan-time dates', () => {
    expect([amountText(880), amountText(-57), amountText(0)]).toEqual(['＋88', '−5.7', '0']);
    expect(dateJa(AT)).toBe('1がつ 5にち');
    expect(dateTimeShort(AT)).toBe('1/5 12:04');
    expect(dateTimeShort(Date.UTC(2026, 0, 5, 16, 5))).toBe('1/6 01:05'); // after 15:00 UTC it is already the next day in Japan
  });
  it('a row: first signup row +88 with the total 88; a settle row shows what went back; a failed job shows 0', () => {
    expect(rowView({ at: AT, reason: 'invite_gift', bucket: 'gift', deltaTenths: 880, balanceAfterTenths: 880 })).toMatchObject({ title: 'しょうたいで もらった', amount: '＋88', balance: 'のこり 88', when: '1/5 12:04', plus: true });
    expect(rowView({ at: AT, reason: 'settle', bucket: 'gift', deltaTenths: -65, balanceAfterTenths: 815, purpose: 'avatar_figure', returnedTenths: 55 })).toMatchObject({ amount: '−6.5', note: '5.5 マナは もどったよ' });
    expect(rowView({ at: AT, reason: 'hold_release', bucket: 'gift', deltaTenths: 0, balanceAfterTenths: 880, purpose: 'avatar_head', returnedTenths: 760 })).toMatchObject({ title: 'つくれなかった（もどった）', amount: '0', note: '76 マナは もどったよ' });
  });
  it('expiry words use the numbers from the core only', () => {
    expect(expiryLine({ at: AT, tenths: 200 })).toBe('このぶん 20 マナは 1がつ 5にち に なくなるよ');
    expect(expiryNote(6)).toBe('マナは かった（もらった）ひから 6かげつで なくなるよ');
    expect(expiryNote(3)).toBe('マナは かった（もらった）ひから 3かげつで なくなるよ');
  });
  it('the banner: only inside a step, once per step, closer step comes back, nothing near = nothing', () => {
    const base: ExpiryInfo = { months: 6, warnDays: [14, 7, 3, 1], now: 0, soon: [{ at: AT, tenths: 200, days: 14, warn: 14 }, { at: AT + 9e8, tenths: 300, days: 30, warn: null }], dates: 2, warnTenths: 200, warn: 14 };
    const b = bannerFor(base, new Set());
    expect(b).toEqual({ key: `${AT}:14`, text: '20 マナが 1がつ 5にち に なくなるよ（あと 14にち）' });
    expect(bannerFor(base, new Set([b!.key]))).toBeNull(); // closed once
    const closer = { ...base, warn: 7, soon: [{ ...base.soon[0], days: 6, warn: 7 }, base.soon[1]] };
    expect(bannerFor(closer, new Set([b!.key]))?.key).toBe(`${AT}:7`); // the next step comes back
    expect(bannerFor({ ...base, warn: null, soon: [{ ...base.soon[0], days: 20, warn: null }] }, new Set())).toBeNull();
    expect(bannerFor(undefined, new Set())).toBeNull();
    expect(bannerFor({ ...closer, soon: [{ ...base.soon[0], days: 0, warn: 1 }], warn: 1 }, new Set())?.text).toBe('20 マナが きょう なくなるよ');
  });
});
