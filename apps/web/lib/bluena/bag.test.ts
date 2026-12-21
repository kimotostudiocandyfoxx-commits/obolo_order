import { describe, expect, it } from 'vitest';
import { GB, MB, usageOf, mockCollection } from '@/lib/moon3d/collectionModel';
import { afterLine, bagFill, bagLine, bagVariantFrom, blockedLine, cardText, detailLine, dotsOf, fillColor, graceLine, overLine, overWari, wariLabel } from './bag';
import { confirmText } from './shelfModel';
import { planKeepOnly } from '@/lib/moon3d/collectionModel';

const u = (used: number, paid: number) => ({ usedBytes: used, paidBytes: paid, ratio: used / paid, over: used > paid, overBytes: Math.max(0, used - paid) });
describe('bag: bytes to わり', () => {
  it('rounds to whole 割; under 1 割 = ほんの すこし; 10 割 / over = いっぱい; empty = からっぽ', () => {
    expect([0, 0.04, 0.099, 0.1, 0.14, 0.15, 0.5, 0.74, 0.94, 0.95, 1, 1.3].map(wariLabel)).toEqual(['からっぽ', 'ほんの すこし', 'ほんの すこし', '1わり', '1わり', '2わり', '5わり', '7わり', '9わり', 'いっぱい', 'いっぱい', 'いっぱい']);
    expect(bagLine(u(3.5 * GB, 5 * GB))).toBe('ふくろ 7わり'); expect(bagLine(u(0.1 * GB, 5 * GB))).toBe('ふくろ ほんの すこし'); expect(bagLine(u(6 * GB, 5 * GB))).toBe('ふくろ いっぱい');
  });
  it('the card sentence and the くわしく line (the only MB / GB)', () => {
    expect(cardText(u(3.5 * GB, 5 * GB))).toBe('いま はらっている ふくろの おおきさの 7わり です');
    expect(cardText(u(5 * GB, 5 * GB))).toBe('いま はらっている ふくろは いっぱい です');
    expect(detailLine(u(2.3 * GB, 5 * GB))).toBe('2.3 GB / 5.0 GB');
    for (const t of [bagLine(u(2 * GB, 5 * GB)), cardText(u(2 * GB, 5 * GB)), overLine(u(3 * GB, 2 * GB)), graceLine(30)]) expect(t).not.toMatch(/MB|GB|ストレージ/);
  });
  it('over: the words, how many 割 to remove, the grace in にち', () => {
    const o = u(2.3 * GB, 2 * GB); expect(overWari(o)).toBe(2); expect(overLine(o)).toBe('ふくろが いっぱい です。あと 2わり ぶん へらすと また つくれます'); expect(blockedLine(o)).toBe(overLine(o));
    expect(overWari(u(2.01 * GB, 2 * GB))).toBe(1); expect(graceLine(30)).toBe('せいりの きげんは あと 30にち'); expect(graceLine(2.2)).toBe('せいりの きげんは あと 3にち');
  });
  it('item dots 1..5 relative to the bag, 0 for nothing', () => {
    const paid = 5 * GB;
    expect([0, 10 * MB, 100 * MB, 300 * MB, 600 * MB, 1.2 * GB].map((b) => dotsOf(b, paid))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(dotsOf(100 * MB, 1 * GB)).toBeGreaterThan(dotsOf(100 * MB, 10 * GB)); // the same item is bigger in a smaller bag
  });
  it('freed portion text: before -> after, and the confirm sentences carry no MB / GB', () => {
    const lib = mockCollection(5); const usage = usageOf(lib, 5 * GB);
    const plan = planKeepOnly(lib, 'vb-t-cat', 't-cat-3');
    expect(afterLine(usage.usedBytes, plan.bytes, usage.paidBytes)).toBe('ふくろが 5わり → 3わり に なります');
    expect(afterLine(6 * GB, 3 * GB, 5 * GB)).toBe('ふくろが いっぱい → 6わり に なります');
    expect(confirmText({ act: 'keepOnly', bundle: 'vb-t-cat', key: 't-cat-3', plan })).toBe('この版だけ のこして、ほかの 3こ を けします');
    expect(confirmText({ act: 'deleteBundle', bundle: 'x', key: 'x', plan })).not.toMatch(/MB|GB/);
  });
  it('fill height and colour (pale when low, richer when high); variant flag', () => {
    expect(bagFill(0)).toBe(0); expect(bagFill(0.01)).toBe(0.07); expect(bagFill(0.5)).toBe(0.5); expect(bagFill(1.4)).toBe(1);
    expect(fillColor(0)).toBe('#fad6e0'); expect(fillColor(1)).toBe('#e06896'); expect(fillColor(0.5)).not.toBe(fillColor(0.2));
    expect([bagVariantFrom('1'), bagVariantFrom('2'), bagVariantFrom('3'), bagVariantFrom(null), bagVariantFrom('9')]).toEqual([1, 2, 3, 2, 2]);
  });
});
