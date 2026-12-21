import { describe, expect, it } from 'vitest';
import { mockCollection, viewOf } from '@/lib/moon3d/collectionModel';
import { cellOf } from '@/lib/moon3d/domeBrowse';
import { ringStrokes, sheetFraction, thumbSize, labelText, REF_R } from './shelfStyle';
import { menuActions, moveTargets, pruneSelection, runEdit, selectedCards, shelfRows, tapAction, toggle, SHELF_MAX } from './shelfModel';

describe('same picture as the dome', () => {
  it('the sheet rows are the dome rows (same folders, order, kinds, items)', () => {
    for (const n of [3, 5, 8]) {
      const lib = mockCollection(n);
      expect(shelfRows(lib).map((r) => [r.id, r.title, r.kind, r.planet, r.items.map((i) => i.id)])).toEqual(viewOf(lib).map((r) => [r.id, r.title, r.kind, r.planet, r.items.map((i) => i.id)]));
    }
    expect(shelfRows(mockCollection(5)).slice(0, 2).map((r) => r.title)).toEqual(['つくった もの', 'あつめた もの']); // the two fixed rows, bottom first
  });
  it('opening a bundle shows its members in that folder, like the dome', () => {
    const lib = mockCollection(5);
    const rows = shelfRows(lib, { folder: 'u-fav', bundle: 'b-sea' });
    expect(rows.find((r) => r.id === 'u-fav')!.items.map((i) => i.id)).toEqual(['a2', 'm4', 'a14', 'a22', 'm9']);
    expect(rows.find((r) => r.id === 'collected')!.items.length).toBe(81); expect(rows.find((r) => r.id === 'made')!.items.length).toBe(15);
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
  const art = rows[1].items[0], song = rows[1].items.find((i) => i.kind === 'song')!, bundle = rows[2].items.find((i) => i.kind === 'bundle')!;
  it('browse: art / song = preview, bundle = open; send: tap = select; edit: tap = menu; pending bundle wins', () => {
    expect(tapAction('browse', art)).toBe('preview'); expect(tapAction('browse', song)).toBe('preview'); expect(tapAction('browse', bundle)).toBe('openBundle');
    expect(tapAction('send', art)).toBe('select'); expect(tapAction('send', bundle)).toBe('openBundle');
    expect(tapAction('send', art, { editing: true })).toBe('menu'); expect(tapAction('browse', bundle, { editing: true })).toBe('menu');
    expect(tapAction('browse', art, { editing: true, pendingBundle: true })).toBe('bundleWith');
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
  const lib = mockCollection(6);
  it('menu actions: smart items can only be moved (copied out); user items can be removed, bundled; bundle members can be taken out', () => {
    const rows = shelfRows(lib); const fav = rows.find((r) => r.id === 'u-fav')!;
    expect(menuActions(lib, rows[1], rows[1].items[0], false)).toEqual(['move']);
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
    let r = runEdit(lib, { t: 'place', from: 'collected', key: 'a30', to: 'u-4', mode: 'copy' }, 1);
    expect(r.ok).toBe(true); expect(shelfRows(r.lib).find((x) => x.id === 'u-4')!.items[0].id).toBe('a30');
    expect(shelfRows(r.lib)[1].items.some((i) => i.id === 'a30')).toBe(true);
    r = runEdit(r.lib, { t: 'place', from: 'u-4', key: 'a30', to: 'u-3', mode: 'move' }, 2);
    expect(shelfRows(r.lib).find((x) => x.id === 'u-4')!.items.some((i) => i.id === 'a30')).toBe(false);
    r = runEdit(r.lib, { t: 'bundle', folder: 'u-3', a: 'a30', b: 'o1' }, 3);
    expect(r.ok).toBe(true); const bd = shelfRows(r.lib).find((x) => x.id === 'u-3')!.items.find((i) => i.kind === 'bundle')!;
    expect(bd.members!.map((m) => m.id).sort()).toEqual(['a30', 'o1']);
    r = runEdit(r.lib, { t: 'dissolve', folder: 'u-3', bundle: bd.id }, 4);
    expect(shelfRows(r.lib).find((x) => x.id === 'u-3')!.items.some((i) => i.kind === 'bundle')).toBe(false);
    expect(runEdit(lib, { t: 'place', from: 'u-fav', key: 'a5', to: 'collected', mode: 'copy' }, 1)).toMatchObject({ ok: false, reason: 'smart' });
  });
});

import { coverOf, deleteVersion, deleteVersionBundle, fmtBytes, keepOnly, meterText, pinCover, planKeepOnly, sizeOf, usageOf, versionsOf, collageOf, GB, MB } from '@/lib/moon3d/collectionModel';

describe('version bundles and storage', () => {
  const lib = mockCollection(5, undefined, true);
  const own = () => shelfRows(lib).find((r) => r.id === 'made')!;
  it('each creation thread is ONE versions bundle in the own folder, newest first, with a V mark = latest number; the cover is the latest by default', () => {
    const bs = own().items.filter((i) => i.bundleKind === 'versions');
    expect(bs.map((b) => b.id).sort()).toEqual(['vb-t-cat', 'vb-t-sea', 'vb-t-song']);
    expect(bs.every((b) => b.vmark === 4 && b.members!.map((m) => m.version).join() === '4,3,2,1')).toBe(true);
    expect(collageOf(bs[0]).length).toBe(1); expect(collageOf(bs[0])[0].id).toBe(coverOf(lib, bs[0].id));
    expect(coverOf(lib, 'vb-t-cat')).toBe('t-cat-4');
    expect(own().items.length).toBe(15); // 3 version bundles + 12 single own works; the versions are not listed separately
  });
  it('opened, the members are V4..V1 with their own marks', () => {
    const rows = shelfRows(lib, { folder: 'made', bundle: 'vb-t-cat' });
    const r = rows.find((x) => x.id === 'made')!;
    expect(r.items.map((i) => [i.version, i.vmark])).toEqual([[4, 4], [3, 3], [2, 2], [1, 1]]);
  });
  it('pin a cover; deleting the pinned cover falls back to the latest', () => {
    let r = pinCover(lib, 'vb-t-cat', 't-cat-2'); expect(coverOf(r.lib, 'vb-t-cat')).toBe('t-cat-2');
    expect(shelfRows(r.lib).find((x) => x.id === 'made')!.items.find((i) => i.id === 'vb-t-cat')!.coverId).toBe('t-cat-2');
    r = deleteVersion(r.lib, 't-cat-2'); expect(r.ok).toBe(true); expect(coverOf(r.lib, 'vb-t-cat')).toBe('t-cat-4'); expect(versionsOf(r.lib, 'vb-t-cat').length).toBe(3);
  });
  it('keep only one favourite: the rest are deleted for good (works, collected, folders) and the bundle becomes the single work', () => {
    const plan = planKeepOnly(lib, 'vb-t-cat', 't-cat-3'); expect(plan.count).toBe(3); expect(plan.bytes).toBe((220 + 260 + 280) * MB);
    const r = keepOnly(lib, 'vb-t-cat', 't-cat-3'); expect(r.ok).toBe(true);
    expect(r.lib.works.filter((w) => w.threadId === 't-cat').map((w) => w.id)).toEqual(['t-cat-3']);
    expect(r.lib.collected.some((c) => c.workId === 't-cat-1')).toBe(false);
    const o = shelfRows(r.lib).find((x) => x.id === 'made')!; expect(o.items.find((i) => i.id === 't-cat-3')!.kind).toBe('art'); expect(o.items.some((i) => i.id === 'vb-t-cat')).toBe(false);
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

import { confirmText, sortBySize } from './shelfModel';
import { planDeleteBundle, planDeleteVersion } from '@/lib/moon3d/collectionModel';
describe('version bundle menu and confirm text', () => {
  const lib = mockCollection(5, undefined, true);
  const rows = shelfRows(lib); const own = rows.find((r) => r.id === 'made')!;
  const vb = own.items.find((i) => i.bundleKind === 'versions')!;
  it('actions: a versions bundle opens / keep-pick / delete-all (in a smart folder too); its members: keep only, pin cover, delete', () => {
    expect(menuActions(lib, own, vb, false)).toEqual(['move', 'open', 'keepPick', 'deleteBundle']);
    const m = shelfRows(lib, { folder: 'made', bundle: vb.id }).find((r) => r.id === 'made')!.items[0];
    expect(menuActions(lib, own, m, true)).toEqual(['move', 'keepOnly', 'pinCover', 'deleteVersion']);
  });
  it('size labels and the biggest-first sort (display only)', () => {
        const sorted = sortBySize(rows).find((r) => r.id === 'made')!.items.map((i) => i.bytes ?? 0);
    expect(sorted).toEqual(sorted.slice().sort((a, b) => b - a));
    expect(sorted[0]).toBe(1070 * MB);
  });
});

import { bottomUp, MADE_ROW, COLLECTED_ROW, createFolder, removeFromFolder, placeEntry, entriesOf } from '@/lib/moon3d/collectionModel';
import { chipsFor, marksOf, planetChips, toggleChip, withChip, withChips } from './shelfModel';
describe('bottom-up layout and the two fixed rows', () => {
  const lib = mockCollection(5);
  it('stored bottom first: Bati row, planet row, then user rows; the sheet / dome show them reversed (the bottom row last)', () => {
    expect(lib.folders.map((f) => f.id)).toEqual([MADE_ROW, COLLECTED_ROW, 'u-fav', 'u-sleep', 'u-3']);
    expect(bottomUp(shelfRows(lib)).map((r) => r.id)).toEqual(['u-3', 'u-sleep', 'u-fav', COLLECTED_ROW, MADE_ROW]);
  });
  it('row 1 = everything the user MADE (threads grouped into version bundles, own works single); row 2 = works of OTHER people from the planets; both newest first', () => {
    const rows = shelfRows(lib); const made = rows.find((r) => r.id === 'made')!, coll = rows.find((r) => r.id === COLLECTED_ROW)!;
    expect(made.items.every((i) => i.bundleKind === 'versions' || i.mine)).toBe(true); expect(made.items.filter((i) => i.bundleKind === 'versions').length).toBe(3);
    expect(made.items.filter((i) => i.kind !== 'bundle').every((i) => !!i.planet)).toBe(true); // a planet mark on single own works
    expect(coll.items.every((i) => !i.mine && !i.threadId && i.bundleKind !== 'versions' && !!i.planet)).toBe(true);
  });
  it('fixed rows cannot be renamed or deleted, but their items copy into user rows; removing a reference never deletes the work', () => {
    const r = placeEntry(lib, { from: COLLECTED_ROW, key: 'a9', to: 'u-sleep', mode: 'copy', now: 1 });
    expect(r.ok).toBe(true); const r2 = removeFromFolder(r.lib, 'u-sleep', 'a9');
    expect(r2.lib.works.some((w) => w.id === 'a9')).toBe(true); expect(entriesOf(r2.lib, r2.lib.folders[1]).some((e) => e.t === 'item' && e.workId === 'a9')).toBe(true);
    expect(removeFromFolder(lib, COLLECTED_ROW, 'a9')).toMatchObject({ ok: false, reason: 'smart' });
  });
  it('a new user row lands right above the fixed rows (the bottom side)', () => {
    const r = createFolder(lib, 'ほし'); expect(r.lib.folders.map((f) => f.id).slice(0, 4)).toEqual([MADE_ROW, COLLECTED_ROW, r.id, 'u-fav']);
  });
  it('planet chips: the planets in the row, tap = filter, tap again = clear; marks', () => {
    const planet = shelfRows(lib).find((r) => r.id === COLLECTED_ROW)!;
    const chips = planetChips(planet); expect(chips).toEqual(expect.arrayContaining(['jupiter', 'mercury', 'moon']));
    let c: string | null = null; c = toggleChip(c, 'moon'); expect(c).toBe('moon'); expect(toggleChip(c, 'moon')).toBeNull();
    const f = withChip(shelfRows(lib), 'moon').find((r) => r.id === COLLECTED_ROW)!; expect(f.items.length).toBeGreaterThan(0); expect(f.items.every((i) => i.planet === 'moon')).toBe(true);
    expect(withChip(shelfRows(lib), 'venus').find((r) => r.id === COLLECTED_ROW)!.items.length).toBe(planet.items.length); // a chip that is not in the row does nothing
    const own = shelfRows(lib).find((r) => r.id === 'made')!.items.find((i) => i.mine && i.kind !== 'bundle')!; expect(marksOf(own)).toEqual({ planet: own.planet, mine: true });
    expect(marksOf(planet.items[0]).mine).toBe(false);
  });
  it('per-folder chips: every row narrows by its own chosen planet, chips are hidden when a row has one planet or none', () => {
    const rows = shelfRows(lib);
    const withMany = rows.filter((r) => chipsFor(r).length > 0);
    expect(withMany.map((r) => r.id)).toContain(COLLECTED_ROW);
    for (const r of rows) expect(chipsFor(r).length === 0 || chipsFor(r).length > 1).toBe(true);
    const row = withMany[0], p = chipsFor(row)[0];
    const out = withChips(rows, { [row.id]: p });
    expect(out.find((r) => r.id === row.id)!.items.every((i) => i.planet === p)).toBe(true);
    for (const r of rows.filter((x) => x.id !== row.id)) expect(out.find((o) => o.id === r.id)!.items).toEqual(r.items); // the other folders stay as they were
    expect(withChips(rows, { [row.id]: 'venus' }).find((r) => r.id === row.id)!.items).toEqual(row.items);
    expect(withChips(rows, {})).toEqual(rows);
  });
});

import { tagOutline, smoothPath, starPath, kindIconOf, LETTER_FONT, NOTE, VTAG } from './shelfStyle';
describe('shared painted-tag recipes (dome canvas and sheet SVG)', () => {
  it('the hand-cut tag outline is seeded (same tag on both surfaces), closed, wobbles within the amplitude', () => {
    const a = tagOutline(7, 200, 36, 18, 1.2, 8), b = tagOutline(7, 200, 36, 18, 1.2, 8), c = tagOutline(8, 200, 36, 18, 1.2, 8);
    expect(a).toEqual(b); expect(a).not.toEqual(c); expect(a.length).toBeGreaterThan(30);
    for (const [x, y] of a) { expect(x).toBeGreaterThan(-2); expect(x).toBeLessThan(202); expect(y).toBeGreaterThan(-2); expect(y).toBeLessThan(38); }
    const d = smoothPath(a); expect(d.startsWith('M')).toBe(true); expect(d.endsWith('Z')).toBe(true); expect(smoothPath([[0, 0]])).toBe('');
  });
  it('icons, star, note and the V mark recipes', () => {
    expect(kindIconOf('bati')).toBe('bati'); expect(kindIconOf('folder')).toBe('folder'); expect(kindIconOf('mars')).toBe('planet');
    expect(starPath(10).split('L').length).toBe(10); expect(NOTE.scale).toBeGreaterThan(1); expect(VTAG.w).toBeGreaterThan(VTAG.h); expect(LETTER_FONT).toContain('Kaisei Decol');
  });
});
