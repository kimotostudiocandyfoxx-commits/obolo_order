import { describe, expect, it } from 'vitest';
import { mockCollection, viewOf } from '@/lib/moon3d/collectionModel';
import { cellOf } from '@/lib/moon3d/domeBrowse';
import { ringStrokes, sheetFraction, thumbSize, labelText, REF_R } from './shelfStyle';
import { menuActions, moveTargets, pruneSelection, runEdit, selectedCards, shelfRows, showsOpenChip, tapAction, toggle, SHELF_MAX } from './shelfModel';

describe('same picture as the dome', () => {
  it('the sheet rows are the dome rows (same folders, order, kinds, items)', () => {
    for (const n of [3, 5, 8]) {
      const lib = mockCollection(n);
      expect(shelfRows(lib).map((r) => [r.id, r.title, r.kind, r.planet, r.items.map((i) => i.id)])).toEqual(viewOf(lib).map((r) => [r.id, r.title, r.kind, r.planet, r.items.map((i) => i.id)]));
    }
    expect(shelfRows(mockCollection(5)).slice(0, 3).map((r) => r.title)).toEqual(['木星のえ', '水星のきょく', 'じぶんの作品']);
  });
  it('opening a bundle shows its members in that folder, like the dome', () => {
    const lib = mockCollection(5);
    const rows = shelfRows(lib, { folder: 'u-fav', bundle: 'b-sea' });
    expect(rows.find((r) => r.id === 'u-fav')!.items.map((i) => i.id)).toEqual(['a2', 'm4', 'a14', 'a22', 'm9']);
    expect(rows.find((r) => r.id === 'jupiter-art')!.items.length).toBe(40);
  });
  it('label text and the ring recipe are deterministic and shared', () => {
    expect(labelText('  ねるまえ ')).toBe('ねるまえ'); expect(labelText('  ')).toBe('フォルダ');
    const a = ringStrokes(123, false), b = ringStrokes(123, false);
    expect(a).toEqual(b); expect(a.length).toBeGreaterThan(12);
    expect(ringStrokes(5, true)[0].w).toBeCloseTo(6.5 * 1.35); expect(ringStrokes(5, false)[0].w).toBeCloseTo(6.5);
    expect(REF_R).toBe(72); expect(cellOf(0, 0)).toBe(0);
  });
});

describe('mode switching and selection', () => {
  const lib = mockCollection(5); const rows = shelfRows(lib);
  const art = rows[0].items[0], song = rows[1].items[0], bundle = rows[3].items.find((i) => i.kind === 'bundle')!;
  it('browse: art / song = preview, bundle = open; send: tap = select; edit: tap = menu; pending bundle wins', () => {
    expect(tapAction('browse', art)).toBe('preview'); expect(tapAction('browse', song)).toBe('preview'); expect(tapAction('browse', bundle)).toBe('openBundle');
    expect(tapAction('send', art)).toBe('select'); expect(tapAction('send', bundle)).toBe('select');
    expect(tapAction('send', art, { editing: true })).toBe('menu'); expect(tapAction('browse', bundle, { editing: true })).toBe('menu');
    expect(tapAction('browse', art, { editing: true, pendingBundle: true })).toBe('bundleWith');
    expect(showsOpenChip('send', bundle, false)).toBe(true); expect(showsOpenChip('browse', bundle, false)).toBe(false); expect(showsOpenChip('send', art, false)).toBe(false);
  });
  it('at most 4 selected, a 5th is ignored, tapping again unselects', () => {
    let s: string[] = [];
    for (const id of ['a0', 'a1', 'a2', 'a3', 'a4']) s = toggle(s, id);
    expect(s).toEqual(['a0', 'a1', 'a2', 'a3']); expect(SHELF_MAX).toBe(4);
    expect(toggle(s, 'a1')).toEqual(['a0', 'a2', 'a3']);
  });
  it('selected cards keep the pick order; a bundle is one card with a collage; vanished ids are dropped', () => {
    const cards = selectedCards(rows, [bundle.id, 'a0', 'ghost', 's0']);
    expect(cards.map((c) => c.id)).toEqual([bundle.id, 'a0', 's0']);
    expect(cards[0].kind).toBe('bundle'); expect(cards[0].collage!.length).toBeLessThanOrEqual(4); expect(cards[0].count).toBe(5);
    expect(pruneSelection(rows, ['a0', 'ghost'])).toEqual(['a0']);
  });
  it('sheet height: <= 55% on iPad (both orientations), <= 70% on a phone', () => {
    expect(sheetFraction(1180, 820)).toBe(0.55); expect(sheetFraction(820, 1180)).toBe(0.55); expect(sheetFraction(390, 844)).toBe(0.7); expect(sheetFraction(844, 390)).toBe(0.7);
    expect(thumbSize(1180, 820)).toBeGreaterThan(thumbSize(390, 844));
  });
});

describe('compact edit = the same operations as the dome', () => {
  const lib = mockCollection(7);
  it('menu actions: smart items can only be moved (copied out); user items can be removed, bundled; bundle members can be taken out', () => {
    const rows = shelfRows(lib); const fav = rows.find((r) => r.id === 'u-fav')!;
    expect(menuActions(lib, rows[0], rows[0].items[0], false)).toEqual(['move']);
    const b = fav.items.find((i) => i.kind === 'bundle')!;
    expect(menuActions(lib, fav, b, false)).toEqual(['move', 'open', 'dissolve', 'bundleWith', 'remove']);
    expect(menuActions(lib, fav, fav.items.find((i) => i.kind === 'art')!, false)).toEqual(['move', 'bundleWith', 'remove']);
    expect(menuActions(lib, fav, b.members![0], true)).toEqual(['move', 'unbundle']);
  });
  it('move targets: user folders only; moving excludes the source', () => {
    expect(moveTargets(lib, 'u-fav', 'copy').map((f) => f.id)).toEqual(['u-fav', 'u-sleep', 'u-3', 'u-4']);
    expect(moveTargets(lib, 'u-fav', 'move').map((f) => f.id)).toEqual(['u-sleep', 'u-3', 'u-4']);
  });
  it('copy from a smart folder into a user folder, then move, then bundle, then dissolve', () => {
    let r = runEdit(lib, { t: 'place', from: 'jupiter-art', key: 'a30', to: 'u-4', mode: 'copy' }, 1);
    expect(r.ok).toBe(true); expect(shelfRows(r.lib).find((x) => x.id === 'u-4')!.items[0].id).toBe('a30');
    expect(shelfRows(r.lib)[0].items.some((i) => i.id === 'a30')).toBe(true);
    r = runEdit(r.lib, { t: 'place', from: 'u-4', key: 'a30', to: 'u-3', mode: 'move' }, 2);
    expect(shelfRows(r.lib).find((x) => x.id === 'u-4')!.items.some((i) => i.id === 'a30')).toBe(false);
    r = runEdit(r.lib, { t: 'bundle', folder: 'u-3', a: 'a30', b: 'o1' }, 3);
    expect(r.ok).toBe(true); const bd = shelfRows(r.lib).find((x) => x.id === 'u-3')!.items.find((i) => i.kind === 'bundle')!;
    expect(bd.members!.map((m) => m.id).sort()).toEqual(['a30', 'o1']);
    r = runEdit(r.lib, { t: 'dissolve', folder: 'u-3', bundle: bd.id }, 4);
    expect(shelfRows(r.lib).find((x) => x.id === 'u-3')!.items.some((i) => i.kind === 'bundle')).toBe(false);
    expect(runEdit(lib, { t: 'place', from: 'u-fav', key: 'a5', to: 'jupiter-art', mode: 'copy' }, 1)).toMatchObject({ ok: false, reason: 'smart' });
  });
});
