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

import { coverOf, deleteVersion, deleteVersionBundle, fmtBytes, keepOnly, meterText, pinCover, planKeepOnly, sizeOf, usageOf, versionsOf, collageOf, GB, MB } from '@/lib/moon3d/collectionModel';

describe('version bundles and storage', () => {
  const lib = mockCollection(5, undefined, true);
  const own = () => shelfRows(lib).find((r) => r.id === 'own-works')!;
  it('each creation thread is ONE versions bundle in the own folder, newest first, with a V mark = latest number; the cover is the latest by default', () => {
    const bs = own().items.filter((i) => i.bundleKind === 'versions');
    expect(bs.map((b) => b.id).sort()).toEqual(['vb-t-cat', 'vb-t-sea', 'vb-t-song']);
    expect(bs.every((b) => b.vmark === 4 && b.members!.map((m) => m.version).join() === '4,3,2,1')).toBe(true);
    expect(collageOf(bs[0]).length).toBe(1); expect(collageOf(bs[0])[0].id).toBe(coverOf(lib, bs[0].id));
    expect(coverOf(lib, 'vb-t-cat')).toBe('t-cat-4');
    expect(own().items.length).toBe(12 + 3); // 12 plain own works + 3 bundles, versions are not listed separately
  });
  it('opened, the members are V4..V1 with their own marks', () => {
    const rows = shelfRows(lib, { folder: 'own-works', bundle: 'vb-t-cat' });
    const r = rows.find((x) => x.id === 'own-works')!;
    expect(r.items.map((i) => [i.version, i.vmark])).toEqual([[4, 4], [3, 3], [2, 2], [1, 1]]);
  });
  it('pin a cover; deleting the pinned cover falls back to the latest', () => {
    let r = pinCover(lib, 'vb-t-cat', 't-cat-2'); expect(coverOf(r.lib, 'vb-t-cat')).toBe('t-cat-2');
    expect(shelfRows(r.lib).find((x) => x.id === 'own-works')!.items.find((i) => i.id === 'vb-t-cat')!.coverId).toBe('t-cat-2');
    r = deleteVersion(r.lib, 't-cat-2'); expect(r.ok).toBe(true); expect(coverOf(r.lib, 'vb-t-cat')).toBe('t-cat-4'); expect(versionsOf(r.lib, 'vb-t-cat').length).toBe(3);
  });
  it('keep only one favourite: the rest are deleted for good (works, collected, folders) and the bundle becomes the single work', () => {
    const plan = planKeepOnly(lib, 'vb-t-cat', 't-cat-3'); expect(plan.count).toBe(3); expect(plan.bytes).toBe((220 + 260 + 280) * MB);
    const r = keepOnly(lib, 'vb-t-cat', 't-cat-3'); expect(r.ok).toBe(true);
    expect(r.lib.works.filter((w) => w.threadId === 't-cat').map((w) => w.id)).toEqual(['t-cat-3']);
    expect(r.lib.collected.some((c) => c.workId === 't-cat-1')).toBe(false);
    const o = shelfRows(r.lib).find((x) => x.id === 'own-works')!; expect(o.items.find((i) => i.id === 't-cat-3')!.kind).toBe('art'); expect(o.items.some((i) => i.id === 'vb-t-cat')).toBe(false);
    expect(keepOnly(lib, 'vb-t-cat', 'nope').ok).toBe(false);
  });
  it('delete a whole bundle; a plain bundle in a user folder loses deleted members and dissolves', () => {
    const r = deleteVersionBundle(lib, 'vb-t-sea'); expect(r.lib.works.some((w) => w.threadId === 't-sea')).toBe(false); expect(r.lib.threads!['t-sea']).toBeUndefined();
    const l2 = mockCollection(5); const r2 = deleteVersion(l2, 'a2'); // b-sea in u-fav had a2
    expect(shelfRows(r2.lib).find((x) => x.id === 'u-fav')!.items.find((i) => i.id === 'b-sea')!.members!.length).toBe(4);
  });
  it('sizes, totals and the meter: used counts only your own works; over-quota state', () => {
    expect(sizeOf(lib, 't-cat-3')).toBe(310 * MB); expect(sizeOf(lib, 'vb-t-cat')).toBe(1070 * MB);
    const u = usageOf(lib, 5 * GB); expect(u.over).toBe(false); expect(meterText(u)).toBe('2.3 / 5 GB');
    const o = usageOf(lib, 2 * GB); expect(o.over).toBe(true); expect(o.ratio).toBeGreaterThan(1); expect(o.overBytes).toBe(o.usedBytes - 2 * GB);
    expect([fmtBytes(0), fmtBytes(4_200), fmtBytes(830 * MB), fmtBytes(2.34 * GB), fmtBytes(12 * GB)]).toEqual(['0', '4 KB', '830 MB', '2.3 GB', '12 GB']);
  });
});

import { confirmText, sizeLabel, sortBySize } from './shelfModel';
import { planDeleteBundle, planDeleteVersion } from '@/lib/moon3d/collectionModel';
describe('version bundle menu and confirm text', () => {
  const lib = mockCollection(5, undefined, true);
  const rows = shelfRows(lib); const own = rows.find((r) => r.id === 'own-works')!;
  const vb = own.items.find((i) => i.bundleKind === 'versions')!;
  it('actions: a versions bundle opens / keep-pick / delete-all (in a smart folder too); its members: keep only, pin cover, delete', () => {
    expect(menuActions(lib, own, vb, false)).toEqual(['move', 'open', 'keepPick', 'deleteBundle']);
    const m = shelfRows(lib, { folder: 'own-works', bundle: vb.id }).find((r) => r.id === 'own-works')!.items[0];
    expect(menuActions(lib, own, m, true)).toEqual(['move', 'keepOnly', 'pinCover', 'deleteVersion']);
  });
  it('confirm sentences name the count and the size', () => {
    expect(confirmText({ act: 'keepOnly', bundle: 'vb-t-cat', key: 't-cat-3', plan: planKeepOnly(lib, 'vb-t-cat', 't-cat-3') })).toBe('この版だけ のこして、ほかの 3こ（760 MB）を けします');
    expect(confirmText({ act: 'deleteVersion', bundle: 'vb-t-cat', key: 't-cat-1', plan: planDeleteVersion(lib, 't-cat-1') })).toBe('この版（220 MB）を けします');
    expect(confirmText({ act: 'deleteBundle', bundle: 'vb-t-song', key: 'vb-t-song', plan: planDeleteBundle(lib, 'vb-t-song') })).toBe('4この版 ぜんぶ（400 MB）を けします');
  });
  it('size labels and the biggest-first sort (display only)', () => {
    expect(sizeLabel(vb)).toMatch(/MB|GB/);
    const sorted = sortBySize(rows).find((r) => r.id === 'own-works')!.items.map((i) => i.bytes ?? 0);
    expect(sorted).toEqual(sorted.slice().sort((a, b) => b - a));
    expect(sorted[0]).toBe(1070 * MB);
  });
});
