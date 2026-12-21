import { describe, expect, it } from 'vitest';
import {
  BROWSE, rowElFor, bottomUp, cellOf, focusFolder, focusIndex, fromCoreFolders, itemPose, mockCollection, viewOf, newState, rowPose, rowsOf, rubber, snapFolder, snapItem,
  stepFolder, stepItem, tapItem, tickState, viewScale, windowOf,
} from './domeBrowse';

describe('mock collection', () => {
  it('2 fixed rows (made by you: version bundles + own works; collected from others: art 40 + songs 25 + mars 16) then user folders with mixed content and bundles', () => {
    const v = viewOf(mockCollection(5));
    expect(v.map((f) => f.kind)).toEqual(['smart', 'smart', 'user', 'user', 'user']);
    expect(v.map((f) => f.id).slice(0, 2)).toEqual(['made', 'collected']);
    expect(v[0].items.filter((i) => i.bundleKind === 'versions').length).toBe(3); expect(v[0].items.length).toBe(15);
    expect(v[1].items.length).toBe(40 + 25 + 16);
    expect(v[0].planet).toBe('bati'); expect(v[1].planet).toBe('planets'); expect(v[2].planet).toBe('folder');
    expect(v[2].items.some((i) => i.kind === 'bundle')).toBe(true);
    expect(new Set(v[2].items.filter((i) => i.kind !== 'bundle').map((i) => i.kind))).toEqual(new Set(['art', 'song'])); // any content in any folder
    expect(mockCollection(9).folders.length).toBe(7); expect(mockCollection(0).folders.length).toBe(5);
    expect(viewOf(mockCollection(8))[6].items.length).toBe(200);
  });
  it('rows are stored bottom first: the bottom-up view puts the Bati row last (the dome starts focused there)', () => {
    const v = viewOf(mockCollection(5)); const r = bottomUp(v);
    expect(r[r.length - 1].id).toBe('made'); expect(r[r.length - 2].id).toBe('collected'); expect(r[0].id).toBe(v[v.length - 1].id);
    expect(newState(r.map((f) => f.items.length), r.length - 1).f).toBe(r.length - 1);
  });
  it('the fixed rows are newest-collected first', () => {
    const l = mockCollection(2); const f = viewOf(l)[1];
    expect(f.items[0].id).toBe('a0');
    const l2 = { ...l, collected: l.collected.map((c) => (c.workId === 'a7' ? { ...c, addedAt: c.addedAt + 1e12 } : c)) };
    expect(viewOf(l2)[1].items[0].id).toBe('a7');
  });
  it('the core adapter maps smart / user folders, bundles and works', () => {
    const w = (id: string, audio?: string) => ({ id, title: id, audio, collectedAt: 5 });
    const c = fromCoreFolders([{ id: 's', name: 'S', kind: 'smart', rule: { kind: 'song' }, works: [w('x', 'a.mp3')] }, { id: 'u', name: 'U', kind: 'user', entries: [{ work: w('y') }, { bundle: { id: 'bb', works: [w('x', 'a.mp3'), w('z')] } }] }]);
    const v = viewOf(c);
    expect(v[0].items.map((i) => i.id)).toEqual(['x']); expect(v[0].items[0].kind).toBe('song');
    expect(v[1].items.map((i) => i.kind)).toEqual(['art', 'bundle']);
  });
});
describe('row layout', () => {
  it('the front item is the largest and centred; sides are smaller and fade', () => {
    const f = itemPose(0, 3, 1), a = itemPose(1, 3, 1), b = itemPose(2, 3, 1);
    expect(f.x).toBe(0); expect(f.size).toBeGreaterThan(a.size); expect(a.size).toBeGreaterThan(b.size);
    expect(f.alpha).toBeGreaterThan(a.alpha); expect(a.alpha).toBeGreaterThan(b.alpha);
  });
  it('symmetric left / right, and neighbours never overlap (true angular gap > 0)', () => {
    for (const d of [0.5, 1, 2, 3]) expect(itemPose(-d, 3, 1).x).toBeCloseTo(-itemPose(d, 3, 1).x, 6);
    for (let i = 0; i < 3; i++) {
      const p = itemPose(i, 3, 1), q = itemPose(i + 1, 3, 1);
      expect((q.x - p.x) - (p.size + q.size) / 2).toBeGreaterThan(0.5);
    }
  });
  it('items beyond the window are invisible; the row arcs gently at the sides (a straight line on the screen, plus a little)', () => {
    expect(itemPose(BROWSE.win + 1, 3, 1).alpha).toBe(0);
    expect(itemPose(3, 3, 1).y).toBeGreaterThan(3); expect(itemPose(3, 3, 1).y).toBeLessThan(8); expect(itemPose(0, 3, 1).y).toBe(3);
  });
  it('the focused folder row is centred and large, neighbours smaller / fainter above and below', () => {
    const c = rowPose(0), up = rowPose(-1), dn = rowPose(1);
    expect(c.el).toBe(BROWSE.rowEl); expect(c.s).toBe(1); expect(c.alpha).toBe(1);
    expect(up.el).toBeGreaterThan(c.el); expect(dn.el).toBeLessThan(c.el);
    expect(up.s).toBeLessThan(1); expect(up.alpha).toBeLessThan(0.6); expect(rowPose(2).alpha).toBe(0);
  });
  it('narrow views shrink the thumbnails (phone portrait), wide views do not', () => {
    expect(viewScale(75)).toBe(1); expect(viewScale(27)).toBe(0.5); expect(viewScale(45)).toBeCloseTo(0.68, 1);
  });
});
describe('alive set', () => {
  it('at most 7 items alive per row and 4 rows; cells are stable while sliding', () => {
    expect(windowOf(10, 40)).toEqual({ from: 7, to: 13 });
    expect(windowOf(0, 40)).toEqual({ from: 0, to: 3 }); expect(windowOf(39, 40)).toEqual({ from: 36, to: 39 });
    expect(rowsOf(1, 3)).toEqual({ from: 0, to: 2 }); expect(rowsOf(0.5, 4).to - rowsOf(0.5, 4).from).toBeLessThanOrEqual(3);
    const cells = new Set<number>();
    for (let r = 0; r < 4; r++) for (let i = 20; i < 27; i++) cells.add(cellOf(r, i));
    expect(cells.size).toBe(28);
    expect(cellOf(1, 8)).toBe(cellOf(1, 15)); // an item keeps its cell while it slides
    expect(cellOf(5, 3)).toBe(cellOf(1, 3)); // rows share buffers mod 4 (never alive together)
  });
});
describe('snapping', () => {
  it('snaps to the nearest item with a throw of at most 3', () => {
    expect(snapItem(4.4, 0, 40)).toBe(4); expect(snapItem(4.4, 3, 40)).toBe(5); expect(snapItem(4.4, 100, 40)).toBe(7);
    expect(snapItem(4.4, -100, 40)).toBe(1); expect(snapItem(0.2, -9, 40)).toBe(0); expect(snapItem(38.8, 9, 40)).toBe(39);
  });
  it('folder drag: finger up past 70 px = the next folder, down = the previous, clipped; a flick works too', () => {
    expect(snapFolder(0, -90, 0, 3)).toBe(1); expect(snapFolder(1, 90, 0, 3)).toBe(0); expect(snapFolder(0, 90, 0, 3)).toBe(0); expect(snapFolder(2, -90, 0, 3)).toBe(2);
    expect(snapFolder(0, -30, -0.8, 3)).toBe(1); expect(snapFolder(0, -30, 0, 3)).toBe(0);
  });
  it('rubber band at the ends', () => { expect(rubber(-1, 10)).toBeCloseTo(-0.35); expect(rubber(10, 10)).toBeCloseTo(9.35); expect(rubber(4, 10)).toBe(4); });
});
describe('focus state', () => {
  it('starts on the first folder / item; stepping and tapping move the focus and clip at the ends', () => {
    const s = newState([40, 25, 12]);
    expect(focusFolder(s)).toBe(0); expect(focusIndex(s)).toBe(0);
    stepItem(s, -1); expect(s.tx[0]).toBe(0);
    stepItem(s, 1); stepItem(s, 1); expect(s.tx[0]).toBe(2);
    stepFolder(s, 1); expect(s.tf).toBe(1); stepFolder(s, 1); stepFolder(s, 1); expect(s.tf).toBe(2);
  });
  it('the easing arrives exactly and the other folders keep their own place', () => {
    const s = newState([40, 25, 12]);
    stepItem(s, 1); stepItem(s, 1); stepFolder(s, 1);
    let n = 0; while (tickState(s, 1 / 60, 11) && n++ < 600);
    expect(s.f).toBe(1); expect(s.x[0]).toBe(2); expect(s.x[1]).toBe(0);
    expect(focusFolder(s)).toBe(1); expect(focusIndex(s)).toBe(0);
    stepItem(s, 1); tickState(s, 1, 0); expect(s.x[1]).toBe(1); expect(s.x[0]).toBe(2); // folder 0 remembers its place
  });
  it('reduced effects: jumps with no in-between frames', () => {
    const s = newState([40, 25]); stepFolder(s, 1); stepItem(s, 1);
    expect(tickState(s, 1 / 60, 0)).toBe(true); expect(s.f).toBe(1);
  });
  it('tap: the front item opens, a side item comes forward, another folder row becomes the focus', () => {
    const s = newState([40, 25, 12]);
    expect(tapItem(s, 0, 0)).toBe('open');
    expect(tapItem(s, 0, 2)).toBe('moved'); expect(s.tx[0]).toBe(2);
    expect(tapItem(s, 1, 0)).toBe('moved'); expect(s.tf).toBe(1);
    expect(tapItem(s, 9, 0)).toBe('none'); expect(tapItem(s, 0, 99)).toBe('none');
  });
  it('a tall (phone portrait) view lowers the focused row; wide views keep it', () => {
    expect(rowElFor(390, 844)).toBeLessThan(BROWSE.rowEl); expect(rowElFor(1180, 820)).toBe(BROWSE.rowEl); expect(rowElFor(820, 1180)).toBeLessThan(BROWSE.rowEl);
  });
});
