import { describe, expect, it } from 'vitest';
import { receiverSideUnsent, removeSavedCopy, REPORTED_JA, SAVED_JA, ZOOM, canReport, canRetryDelivery, clampPan, clampZoom, deliveryNote, emptyLib, frameFor, gridFor, isSaved, nextDelivery, reportEntry, saveReceived, shortName, shouldDismiss, type Reportable } from './attachMsg';
import { canRetract, lastLiveText, retractEntries, type RetractEntry } from './retract';
import { plateSlices } from './pages';
import type { CardItem } from './workCard';
import { toCards, type AttachItem } from './attach';

const CARD: CardItem = { id: 'w1', title: 'ほしの え', kind: 'art', imageUrl: 'x', bytes: 1000 };
const USE = { usedBytes: 10, paidBytes: 1000, over: false, overBytes: 0 };
const FR = { id: 'e03', name: 'シン' };

describe('attachment frames', () => {
  it('keeps the shape inside the box', () => {
    expect(frameFor(1.5, 240, 240)).toEqual({ w: 240, h: 160 });
    expect(frameFor(0.5, 240, 240)).toEqual({ w: 120, h: 240 });
    expect(frameFor(1, 200, 300)).toEqual({ w: 200, h: 200 });
  });
  it('a needle or a strip is limited and an unknown shape is square', () => {
    expect(frameFor(0.05, 240, 240).w).toBeGreaterThanOrEqual(100);
    expect(frameFor(12, 240, 240).h).toBeGreaterThanOrEqual(100);
    expect(frameFor(undefined, 200, 200)).toEqual({ w: 200, h: 200 });
    expect(frameFor(NaN, 200, 200)).toEqual({ w: 200, h: 200 });
  });
  it('grids for 1..4 items', () => { expect(gridFor(1)).toEqual({ cols: 1, rows: 1 }); expect(gridFor(2)).toEqual({ cols: 2, rows: 1 }); expect(gridFor(4)).toEqual({ cols: 2, rows: 2 }); });
  it('long file names are shortened in the middle and keep the extension', () => {
    expect(shortName('a.jpg')).toBe('a.jpg');
    const n = shortName('とてもとてもとてもとてもながいなまえのしゃしん.jpg', 14);
    expect([...n].length).toBeLessThanOrEqual(14); expect(n.endsWith('.jpg')).toBe(true); expect(n).toContain('…');
  });
});

describe('delivery states of my own attachment', () => {
  it('sending -> sent, or failed; a retry starts again; offline gives no retry and a calm note', () => {
    expect(nextDelivery('sending', true)).toBe('sent'); expect(nextDelivery('sending', false)).toBe('failed'); expect(nextDelivery('failed', true)).toBe('sending'); expect(nextDelivery('sent', false)).toBe('sent');
    expect(canRetryDelivery('failed', true)).toBe(true); expect(canRetryDelivery('failed', false)).toBe(false); expect(canRetryDelivery('sent', true)).toBe(false);
    expect(deliveryNote('failed', true)).toContain('もういちど'); expect(deliveryNote('failed', false)).toContain('つながって'); expect(deliveryNote('sent', true)).toBeNull();
  });
});

describe('putting a received item away in Bluena', () => {
  it('saves a copy under the friend, planet from the item, and is idempotent', () => {
    const a = saveReceived(emptyLib(), { ...CARD, planet: 'jupiter' }, FR, USE, 5);
    expect(a.state).toBe('saved'); expect(a.lib.collected).toHaveLength(1); expect(a.lib.works[0]).toMatchObject({ planet: 'jupiter', author: 'シン', mine: false, title: 'ほしの え' });
    expect(isSaved(a.lib, CARD)).toBe(true);
    const b = saveReceived(a.lib, CARD, FR, USE, 9);
    expect(b.state).toBe('already'); expect(b.lib).toBe(a.lib); expect(b.lib.collected).toHaveLength(1);
    expect(SAVED_JA).toBe('しまってあるよ');
  });
  it('a planet defaults to the moon; a song stays a song', () => {
    expect(saveReceived(emptyLib(), CARD, FR, USE, 1).lib.works[0].planet).toBe('moon');
    expect(saveReceived(emptyLib(), { ...CARD, kind: 'song' }, FR, USE, 1).lib.works[0].kind).toBe('song');
  });
  it('an over-quota bag does not save and gives the existing over-quota line', () => {
    const r = saveReceived(emptyLib(), CARD, FR, { usedBytes: 2000, paidBytes: 1000, over: true, overBytes: 1000 }, 1);
    expect(r.state).toBe('full'); expect(r.lib.collected).toHaveLength(0); expect(r.note).toContain('ふくろが いっぱい');
  });
});

describe('reporting a received item (a quiet entry: chat is with friends only)', () => {
  const E = (key: string, side: 'me' | 'them', kind: Reportable['kind'] = 'cards'): Reportable => ({ key, side, kind, cards: [CARD], chunks: [] });
  it('only a friend\'s attachment can be reported; the content is dropped', () => {
    expect(canReport(E('a', 'them'))).toBe(true); expect(canReport(E('a', 'me'))).toBe(false); expect(canReport(E('a', 'them', 'text'))).toBe(false);
    const l = reportEntry([E('a', 'them'), E('b', 'me')], 'a');
    expect(l[0].reported).toBe(true); expect(l[0].cards).toBeUndefined(); expect(JSON.stringify(l[0])).not.toContain('ほしの');
    expect(canReport(l[0])).toBe(false); expect(REPORTED_JA).toBe('ひょうじしません');
  });
});

describe('attachments as bubbles, plates and unsend', () => {
  const ITEM: AttachItem = { id: 'p1', kind: 'image', name: 'a.jpg', size: 2048, w: 800, h: 600, thumb: 't', url: 'u' };
  it('cards carry the aspect and the size', () => { expect(toCards([ITEM])[0]).toMatchObject({ media: 'image', aspect: 800 / 600, bytes: 2048 }); });
  const mine = (key: string): RetractEntry => ({ key, side: 'me', kind: 'cards', status: 'sent', msgId: `m-${key}`, chunks: [], cards: toCards([ITEM]) });
  const them = (key: string): RetractEntry => ({ key, side: 'them', kind: 'cards', chunks: [], cards: [CARD] });
  const text = (key: string): RetractEntry => ({ key, side: 'them', kind: 'text', chunks: [{}], text: 'a' });
  it('an attachment is the newest bubble; unsend (or a report) makes the one before it the bubble', () => {
    const l = [text('t'), mine('m1')];
    expect(lastLiveText(l)).toBe(1);
    expect(lastLiveText(retractEntries(l, 'm1').list)).toBe(0);
    expect(lastLiveText([text('t'), { ...them('f1'), reported: true }])).toBe(0);
  });
  it('unsend works for attachments and removes the content from the displayed state', () => {
    expect(canRetract(mine('m1'))).toBe(true); expect(canRetract(them('f1'))).toBe(false);
    const r = retractEntries([mine('m1')], 'm1').list[0];
    expect(r.retracted).toBe(true); expect(r.cards).toBeUndefined(); expect(JSON.stringify(r)).not.toContain('"t"');
  });
  it('the history gets one plate per attachment, in order (counted as one line each)', () => {
    expect(plateSlices([2, 1, 1], 2, 4, 0).map((x) => x.key)).toEqual(['0#0', '1#0']);
  });
});

describe('viewer limits', () => {
  it('zoom 1x..5x, the pan stays inside the zoomed picture, a swipe down closes only when not zoomed', () => {
    expect(clampZoom(0.3)).toBe(ZOOM.min); expect(clampZoom(9)).toBe(ZOOM.max); expect(clampZoom(2)).toBe(2);
    expect(clampPan(500, 1, 400)).toBe(0); expect(clampPan(500, 2, 400)).toBe(200); expect(clampPan(-500, 3, 400)).toBe(-400);
    expect(shouldDismiss(120, 1)).toBe(true); expect(shouldDismiss(120, 2)).toBe(false); expect(shouldDismiss(40, 1)).toBe(false);
  });
});

describe('policy A: the sender unsends, the receiver\'s saved copy goes too', () => {
  it('removing a saved copy takes the work and its reference, nothing else, and is idempotent', () => {
    const other: CardItem = { ...CARD, id: 'w2', title: 'ほかの え' };
    let lib = saveReceived(emptyLib(), CARD, FR, USE, 1).lib;
    lib = saveReceived(lib, other, FR, USE, 2).lib;
    const a = removeSavedCopy(lib, CARD);
    expect(isSaved(a, CARD)).toBe(false); expect(isSaved(a, other)).toBe(true); expect(a.works).toHaveLength(1); expect(a.collected).toHaveLength(1);
    expect(removeSavedCopy(a, CARD)).toBe(a); // already gone: nothing changes
    expect(removeSavedCopy(emptyLib(), CARD).collected).toHaveLength(0);
  });
  it('a friend unsending an item I saved: the entry becomes a placeholder AND my copy is deleted', () => {
    const lib = saveReceived(emptyLib(), CARD, FR, USE, 1).lib;
    const entries = [{ key: 'f1', side: 'them' as const, kind: 'cards', cards: [CARD], chunks: [] as unknown[] }, { key: 'm1', side: 'me' as const, kind: 'cards', cards: [CARD], chunks: [] as unknown[] }];
    const r = receiverSideUnsent(entries, lib, 'f1');
    expect(r.lib.collected).toHaveLength(0); expect(r.entries[0]).toMatchObject({ retracted: true }); expect(r.entries[0].cards).toBeUndefined();
    expect(r.entries[1].cards).toBeDefined(); // my own entry is not touched
    expect(receiverSideUnsent(entries, lib, 'm1').lib).toBe(lib); // only a friend's item can be unsent from this side
  });
});
