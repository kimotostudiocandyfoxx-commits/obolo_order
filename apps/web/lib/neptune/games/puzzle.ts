import type { Art } from './art';
import { Fx } from './fx';
import { clamp, LH, LW, PAL, pearl, rng, roundRect, sea, text, type Ctl, type GameSound, type MiniGame } from './types';

/**
 * PUZZLE: しんじゅならべ (pearl match-3). An 8 x 5 board of pearls in five soft colours. Swap two neighbours so that three or more of one colour line up (row or column); they pop, the pearls above fall, new ones drift in, chains count more.
 * D-pad moves the cursor and A picks / swaps; with a finger: tap a pearl and then its neighbour, or swipe a pearl. A swap that makes no line slides back. If no swap is possible the board is shuffled. Round: 90 seconds.
 */
export const BOARD = { cols: 8, rows: 5, cell: 20, colors: 5, x0: 40, y0: 14 } as const;
export type Grid = number[][]; // [row][col], -1 = empty
/** every cell that belongs to a line of 3 or more of one colour */
export function findMatches(grid: Grid): boolean[][] {
  const R = grid.length, C = grid[0].length, m = grid.map((r) => r.map(() => false));
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const v = grid[r][c]; if (v < 0) continue; let n = 1; while (c + n < C && grid[r][c + n] === v) n++; if (n >= 3) for (let k = 0; k < n; k++) m[r][c + k] = true; }
  for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const v = grid[r][c]; if (v < 0) continue; let n = 1; while (r + n < R && grid[r + n][c] === v) n++; if (n >= 3) for (let k = 0; k < n; k++) m[r + k][c] = true; }
  return m;
}
export const count = (m: boolean[][]): number => m.reduce((a, r) => a + r.filter(Boolean).length, 0);
const swapped = (g: Grid, a: [number, number], b: [number, number]): Grid => { const h = g.map((r) => r.slice()); const t = h[a[0]][a[1]]; h[a[0]][a[1]] = h[b[0]][b[1]]; h[b[0]][b[1]] = t; return h; };
/** is there at least one swap of two neighbours that makes a line? */
export function hasMove(grid: Grid): boolean {
  const R = grid.length, C = grid[0].length;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { if (c + 1 < C && count(findMatches(swapped(grid, [r, c], [r, c + 1]))) > 0) return true; if (r + 1 < R && count(findMatches(swapped(grid, [r, c], [r + 1, c]))) > 0) return true; }
  return false;
}
/** drops the pearls above every hole; the holes end up on top (-1) */
export function collapse(grid: Grid): Grid {
  const R = grid.length, C = grid[0].length, out = grid.map((r) => r.slice());
  for (let c = 0; c < C; c++) { let w = R - 1; for (let r = R - 1; r >= 0; r--) if (out[r][c] >= 0) { const v = out[r][c]; out[r][c] = -1; out[w][c] = v; w--; } }
  return out;
}
type Mode = 'idle' | 'swap' | 'back' | 'clear' | 'fall';
export class PearlMatch implements MiniGame {
  readonly genre = 'puzzle' as const; readonly name = 'しんじゅならべ'; readonly hint = 'となりと いれかえて 3つ そろえよう'; readonly duration = 90;
  grid: Grid = []; cur: [number, number] = [2, 3]; sel: [number, number] | null = null; pts = 0; combo = 0; mode: Mode = 'idle'; timer = 0; pair: [[number, number], [number, number]] | null = null; pop: boolean[][] = []; time = 0; moves = 0; private rnd = rng(1); private sfx: GameSound[] = []; private drag: { cell: [number, number]; x: number; y: number } | null = null; private fx = new Fx(); private art: Art | null = null;
  setArt(a: Art): void { this.art = a; }
  init(seed: number): void {
    this.rnd = rng(seed); this.pts = 0; this.combo = 0; this.mode = 'idle'; this.timer = 0; this.sel = null; this.pair = null; this.time = 0; this.moves = 0; this.cur = [2, 3]; this.sfx = []; this.drag = null; this.fx.clear(); this.newBoard();
  }
  private pick(): number { return Math.floor(this.rnd() * BOARD.colors); }
  /** a board without a ready-made line but with at least one move */
  newBoard(): void {
    for (let tries = 0; tries < 200; tries++) {
      const g: Grid = Array.from({ length: BOARD.rows }, () => Array.from({ length: BOARD.cols }, () => this.pick()));
      for (let k = 0; k < 20 && count(findMatches(g)) > 0; k++) { const m = findMatches(g); for (let r = 0; r < g.length; r++) for (let c = 0; c < g[0].length; c++) if (m[r][c]) g[r][c] = this.pick(); }
      if (count(findMatches(g)) === 0 && hasMove(g)) { this.grid = g; return; }
    }
    this.grid = Array.from({ length: BOARD.rows }, (_, r) => Array.from({ length: BOARD.cols }, (_, c) => (c + r * 2) % BOARD.colors));
  }
  private cellAt(x: number, y: number): [number, number] | null { const c = Math.floor((x - BOARD.x0) / BOARD.cell), r = Math.floor((y - BOARD.y0) / BOARD.cell); return r >= 0 && r < BOARD.rows && c >= 0 && c < BOARD.cols ? [r, c] : null; }
  /** try to swap two neighbouring cells: a line is made -> it stays and clears; otherwise it slides back */
  trySwap(a: [number, number], b: [number, number]): boolean {
    if (this.mode !== 'idle' || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return false;
    this.grid = swapped(this.grid, a, b); this.pair = [a, b]; this.sel = null; this.sfx.push('snap');
    if (count(findMatches(this.grid)) > 0) { this.mode = 'swap'; this.timer = 0.14; this.combo = 0; this.moves++; return true; }
    this.mode = 'back'; this.timer = 0.2; return false;
  }
  private choose(rc: [number, number]): void {
    if (this.sel && this.sel[0] === rc[0] && this.sel[1] === rc[1]) { this.sel = null; return; }
    if (this.sel && Math.abs(this.sel[0] - rc[0]) + Math.abs(this.sel[1] - rc[1]) === 1) { this.trySwap(this.sel, rc); return; }
    this.sel = rc; this.sfx.push('chip');
  }
  update(dt: number, c: Ctl): void {
    this.time += dt; this.fx.update(dt);
    if (this.mode === 'idle') {
      if (c.hit.left) this.cur[1] = clamp(this.cur[1] - 1, 0, BOARD.cols - 1); if (c.hit.right) this.cur[1] = clamp(this.cur[1] + 1, 0, BOARD.cols - 1); if (c.hit.up) this.cur[0] = clamp(this.cur[0] - 1, 0, BOARD.rows - 1); if (c.hit.down) this.cur[0] = clamp(this.cur[0] + 1, 0, BOARD.rows - 1);
      if (c.hit.a || c.hit.b) this.choose([this.cur[0], this.cur[1]]);
      const p = c.pointer; if (p.pressed) { const rc = this.cellAt(p.x, p.y); this.drag = rc ? { cell: rc, x: p.x, y: p.y } : null; }
      if (this.drag && p.down) { const dx = p.x - this.drag.x, dy = p.y - this.drag.y; if (Math.hypot(dx, dy) > BOARD.cell * 0.55) { const [r, cc] = this.drag.cell; const to: [number, number] = Math.abs(dx) > Math.abs(dy) ? [r, cc + Math.sign(dx)] : [r + Math.sign(dy), cc]; this.drag = null; if (to[0] >= 0 && to[0] < BOARD.rows && to[1] >= 0 && to[1] < BOARD.cols) this.trySwap([r, cc], to); } }
      if (this.drag && p.released) { const rc = this.drag.cell; this.drag = null; this.cur = [rc[0], rc[1]]; this.choose(rc); }
      return;
    }
    this.timer -= dt; if (this.timer > 0) return;
    if (this.mode === 'back' && this.pair) { this.grid = swapped(this.grid, this.pair[0], this.pair[1]); this.pair = null; this.mode = 'idle'; return; }
    if (this.mode === 'swap') { this.startClear(); return; }
    if (this.mode === 'clear') { this.grid = this.grid.map((r, ri) => r.map((v, ci) => (this.pop[ri][ci] ? -1 : v))); this.grid = collapse(this.grid); for (let cc = 0; cc < BOARD.cols; cc++) for (let r = 0; r < BOARD.rows; r++) if (this.grid[r][cc] < 0) this.grid[r][cc] = this.pick(); this.mode = 'fall'; this.timer = 0.2; return; }
    if (this.mode === 'fall') { if (count(findMatches(this.grid)) > 0) { this.startClear(); return; } this.combo = 0; this.mode = 'idle'; if (!hasMove(this.grid)) { this.newBoard(); this.sfx.push('whoosh'); } }
  }
  private startClear(): void {
    this.pop = findMatches(this.grid); const n = count(this.pop); this.combo++; const gain = n * 10 * this.combo + (n > 3 ? (n - 3) * 10 : 0); this.pts += gain; let sx = 0, sy = 0; const cols = [PAL.pink, PAL.lilac, '#8fb8f0', '#b4e3a2', PAL.lamp];
    for (let r = 0; r < BOARD.rows; r++) for (let c = 0; c < BOARD.cols; c++) if (this.pop[r][c]) { const x = BOARD.x0 + c * BOARD.cell + BOARD.cell / 2, y = BOARD.y0 + r * BOARD.cell + BOARD.cell / 2; sx += x; sy += y; this.fx.burst(x, y, cols[this.grid[r][c] % 5], 4, 32); }
    this.fx.float(sx / n, sy / n, `+${gain}`, '#ffffff'); this.mode = 'clear'; this.timer = 0.22; this.sfx.push(this.combo >= 3 ? 'chime' : 'pop');
  }
  score(): number { return this.pts; }
  done(): boolean { return false; }
  extra(): string { return `${this.moves} かい いれかえた`; }
  sounds(): GameSound[] { const s = this.sfx; this.sfx = []; return s; }
  draw(g: CanvasRenderingContext2D): void {
    sea(g, this.time, '#bfe8f0', '#a9b8ea'); const { cell, x0, y0 } = BOARD;
    g.fillStyle = 'rgba(255,255,255,0.35)'; roundRect(g, x0 - 3, y0 - 3, cell * BOARD.cols + 6, cell * BOARD.rows + 6, 6); g.fill();
    const colors = [PAL.pink, PAL.lilac, '#8fb8f0', '#b4e3a2', PAL.lamp];
    for (let r = 0; r < BOARD.rows; r++) for (let c = 0; c < BOARD.cols; c++) {
      const v = this.grid[r]?.[c]; if (v === undefined || v < 0) continue; let x = x0 + c * cell + cell / 2, y = y0 + r * cell + cell / 2; const pair = this.pair; const isP = pair && ((pair[0][0] === r && pair[0][1] === c) || (pair[1][0] === r && pair[1][1] === c));
      if (this.mode === 'back' && isP) x += Math.sin(this.time * 60) * 1.4; let rad = cell * 0.4; if (this.mode === 'clear' && this.pop[r]?.[c]) rad *= clamp(this.timer / 0.22, 0, 1);
      this.gem(g, x, y, rad, v % 5, colors[v % colors.length]);
    }
    if (this.mode === 'idle') { g.strokeStyle = '#ffffff'; g.lineWidth = 2; roundRect(g, x0 + this.cur[1] * cell + 1, y0 + this.cur[0] * cell + 1, cell - 2, cell - 2, 5); g.stroke(); }
    if (this.sel) { g.strokeStyle = PAL.coral; g.lineWidth = 2.5; roundRect(g, x0 + this.sel[1] * cell + 1.5, y0 + this.sel[0] * cell + 1.5, cell - 3, cell - 3, 5); g.stroke(); }
    if (this.combo >= 2) text(g, `${this.combo} れんさ！`, LW - 30, 60, 11, '#ffffff');
    this.fx.draw(g); void LH;
  }
  /** five clearly different SHAPES as well as colours (so no two look alike for colour-blind players): round pearl, diamond, triangle, rounded square, star */
  private gem(g: CanvasRenderingContext2D, x: number, y: number, r: number, kind: number, color: string): void {
    if (r <= 0.3) return; if (this.art?.draw(g, `gem${kind}`, x, y, r * 2.3)) return; g.fillStyle = color; g.strokeStyle = 'rgba(92,107,134,0.55)'; g.lineWidth = 1; g.beginPath();
    if (kind === 0) g.arc(x, y, r, 0, Math.PI * 2); else if (kind === 1) { g.moveTo(x, y - r * 1.15); g.lineTo(x + r * 0.95, y); g.lineTo(x, y + r * 1.15); g.lineTo(x - r * 0.95, y); g.closePath(); } else if (kind === 2) { g.moveTo(x, y - r * 1.05); g.lineTo(x + r * 1.1, y + r * 0.85); g.lineTo(x - r * 1.1, y + r * 0.85); g.closePath(); } else if (kind === 3) { roundRect(g, x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.4); } else { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.5 : r * 1.2; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
    g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.32, r * 0.24, 0, Math.PI * 2); g.fill();
  }
}
