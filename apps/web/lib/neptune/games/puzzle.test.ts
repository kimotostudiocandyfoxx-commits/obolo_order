import { describe, expect, it } from 'vitest';
import { BOARD, collapse, count, findMatches, hasMove, PearlMatch, type Grid } from './puzzle';
import { emptyCtl } from './types';

const G = (rows: string[]): Grid => rows.map((r) => r.split('').map((ch) => (ch === '.' ? -1 : Number(ch))));
const run = (p: PearlMatch, sec: number) => { for (let i = 0; i < Math.round(sec * 60); i++) p.update(1 / 60, emptyCtl()); };
describe('pearl match rules', () => {
  it('finds lines of three or more in rows and columns, not pairs', () => {
    expect(count(findMatches(G(['00013', '12345', '34512'])))).toBe(3); // row 0: 000 only
    const v = findMatches(G(['1', '1', '1', '2'])); expect(count(v)).toBe(3);
    expect(count(findMatches(G(['0101', '1010', '0101', '1010'])))).toBe(0);
  });
  it('a line of five counts all five and crossing lines count once each', () => {
    expect(count(findMatches(G(['00000', '12345'])))).toBe(5);
    expect(count(findMatches(G(['011', '011', '000'])))).toBe(5);
  });
  it('collapse drops pearls into the holes', () => {
    expect(collapse(G(['1', '.', '2', '.']))).toEqual(G(['.', '.', '1', '2']));
  });
  it('hasMove sees a swap that makes a line and none on a dead board', () => {
    expect(hasMove(G(['0010', '1101', '2222'].map((r) => r.replace('2222', '2345'))))).toBe(true);
    expect(hasMove(G(['0123', '2301', '0123', '2301']))).toBe(false);
  });
});
describe('PearlMatch', () => {
  it('a fresh board has no line and at least one move, for many seeds', () => {
    for (let s = 1; s < 30; s++) { const p = new PearlMatch(); p.init(s); expect(count(findMatches(p.grid))).toBe(0); expect(hasMove(p.grid)).toBe(true); expect(p.grid).toHaveLength(BOARD.rows); }
  });
  it('a swap that makes no line slides back and scores nothing', () => {
    const p = new PearlMatch(); p.init(1); p.grid = G(['01234012', '12340123', '23401234', '34012340', '40123401']); const before = p.grid.map((r) => r.slice());
    expect(p.trySwap([0, 0], [0, 1])).toBe(false); run(p, 0.5); expect(p.grid).toEqual(before); expect(p.score()).toBe(0);
  });
  it('a good swap clears the line, refills the board and scores', () => {
    const p = new PearlMatch(); p.init(2); p.grid = G(['00100000', '12340123', '23401234', '34012340', '40123401']); p.grid[0][2] = 1;
    // row 0: 0 0 1 0 ... swap (0,2) with (1,2)=3? make it precise
    p.grid = G(['00300123', '12040123', '23401234', '34012340', '40123401']); expect(p.trySwap([0, 2], [1, 2])).toBe(true); run(p, 2);
    expect(p.score()).toBeGreaterThanOrEqual(30); expect(p.grid.flat().every((v) => v >= 0)).toBe(true);
  });
  it('the D-pad cursor and A select then swap neighbours', () => {
    const p = new PearlMatch(); p.init(3); p.grid = G(['00300123', '12040123', '23401234', '34012340', '40123401']); p.cur = [0, 2]; const a = emptyCtl(); a.hit.a = true; p.update(1 / 60, a); expect(p.sel).toEqual([0, 2]);
    const d = emptyCtl(); d.hit.down = true; p.update(1 / 60, d); p.update(1 / 60, emptyCtl()); expect(p.cur).toEqual([1, 2]); p.update(1 / 60, a); run(p, 1.5); expect(p.score()).toBeGreaterThan(0);
  });
  it('a swipe on the screen swaps the pearl with its neighbour', () => {
    const p = new PearlMatch(); p.init(3); p.grid = G(['00300123', '12040123', '23401234', '34012340', '40123401']);
    const x = BOARD.x0 + 2.5 * BOARD.cell, y = BOARD.y0 + 0.5 * BOARD.cell; const c = emptyCtl(); c.pointer = { x, y, down: true, pressed: true, released: false }; p.update(1 / 60, c);
    const m = emptyCtl(); m.pointer = { x, y: y + BOARD.cell, down: true, pressed: false, released: false }; p.update(1 / 60, m); run(p, 1.5); expect(p.score()).toBeGreaterThan(0);
  });
  it('a dead board is reshuffled', () => {
    const p = new PearlMatch(); p.init(4); p.grid = G(['01230123', '23012301', '01230123', '23012301', '01230123']); p.mode = 'fall'; p.timer = 0; p.update(1 / 60, emptyCtl()); expect(hasMove(p.grid)).toBe(true);
  });
  it('a round lasts between 60 and 120 seconds', () => { const d = new PearlMatch().duration; expect(d).toBeGreaterThanOrEqual(60); expect(d).toBeLessThanOrEqual(120); });
});
