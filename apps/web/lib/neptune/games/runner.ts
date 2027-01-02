import type { Art } from './art';
import { clamp, emptyCtl, LH, LW, noKeys, PAL, roundRect, text, type Ctl, type GameSound, type MiniGame } from './types';

/** where the best score is kept: one number per genre, on the device only (the shell console passes localStorage wrapped in try / catch) */
export interface BestStore { get(genre: string): number; set(genre: string, v: number): void }
export const memoryBest = (): BestStore => { const m = new Map<string, number>(); return { get: (g) => m.get(g) ?? 0, set: (g, v) => { m.set(g, v); } }; };
export const localBest = (): BestStore => ({
  get: (g) => { try { const v = Number(window.localStorage.getItem(`neptune.best.${g}`)); return Number.isFinite(v) ? v : 0; } catch { return 0; } },
  set: (g, v) => { try { window.localStorage.setItem(`neptune.best.${g}`, String(v)); } catch { /* no storage: the best is not kept */ } },
});
export type Phase = 'ready' | 'play' | 'over';
const T = { start: 'あそぶ', again: 'もういちど', score: 'スコア', best: 'ベスト', newBest: 'しんきろく！' };

/**
 * Wraps one MiniGame with the parts every game shares: the start card, the play clock, the end card with score / best / retry, edge detection of the keys, the logical screen scaling, and the queue of sounds.
 * `update` is only called while the console is open, so a closed console pauses the game by itself.
 */
export class Runner {
  /** shown on the start card instead of the built-in game's own name (the member's game this shell stands in for) and its maker; the silent demo plays behind the start card */
  title?: string; maker?: string; demoCtl?: (g: MiniGame) => Ctl;
  phase: Phase = 'ready'; t = 0; best: number; newBest = false; private over = 0; private seed = 1; private prev: Ctl = emptyCtl(); private sfx: GameSound[] = [];
  constructor(readonly game: MiniGame, private store: BestStore, seed = 1) { this.best = store.get(game.genre); this.seed = seed; game.init(seed); }
  setArt(a: Art): void { this.game.setArt?.(a); }
  /** keys that went down now = held now and not held last frame */
  private edges(c: Ctl): Ctl {
    const p = this.prev, k = noKeys(); for (const id of ['left', 'right', 'up', 'down', 'a', 'b'] as const) k[id] = c[id] && !p[id] || c.hit[id];
    const ptr = { ...c.pointer, pressed: c.pointer.pressed || (c.pointer.down && !p.pointer.down), released: c.pointer.released || (!c.pointer.down && p.pointer.down) };
    return { ...c, hit: k, pointer: ptr };
  }
  update(dt: number, raw: Ctl): void {
    const c = this.edges(raw); this.prev = { ...raw, hit: noKeys() }; dt = clamp(dt, 0, 0.05);
    const tap = c.hit.a || c.hit.b || c.pointer.pressed;
    if (this.phase === 'ready') { if (this.demoCtl) { this.game.update(dt, this.demoCtl(this.game)); this.game.sounds(); if (this.game.done()) this.game.init(this.seed); } if (tap) this.begin(); return; }
    if (this.phase === 'over') { this.over += dt; if (this.over > 0.7 && tap) this.begin(); return; }
    this.t += dt; this.game.update(dt, c); this.sfx.push(...this.game.sounds());
    if (this.game.done() || this.t >= this.game.duration) this.finish();
  }
  begin(): void { this.seed = (this.seed * 1103515245 + 12345) >>> 0; this.game.init(this.seed); this.game.sounds(); this.t = 0; this.over = 0; this.newBest = false; this.phase = 'play'; this.sfx.push('chip'); }
  private finish(): void {
    const s = this.game.score(); this.newBest = s > this.best; if (this.newBest) { this.best = s; this.store.set(this.game.genre, s); } this.phase = 'over'; this.over = 0; this.sfx.push(this.newBest ? 'chime' : 'poyo');
  }
  /** the sounds to play now (drained) */
  sounds(): GameSound[] { const s = this.sfx; this.sfx = []; return s; }
  /** draws into a canvas of any size: the logical screen is scaled to fit and centred */
  draw(g: CanvasRenderingContext2D, w: number, h: number): void {
    const s = Math.min(w / LW, h / LH); g.save(); g.clearRect(0, 0, w, h); g.translate((w - LW * s) / 2, (h - LH * s) / 2); g.scale(s, s); g.beginPath(); g.rect(0, 0, LW, LH); g.clip();
    this.game.draw(g);
    if (this.phase === 'play') {
      text(g, String(this.game.score()), 24, 14, 13, '#ffffff', 'left');
      const f = clamp(1 - this.t / this.game.duration, 0, 1); g.fillStyle = 'rgba(255,255,255,0.4)'; roundRect(g, 74, 10, LW - 100, 5, 2.5); g.fill(); g.fillStyle = PAL.lamp; roundRect(g, 74, 10, (LW - 100) * f, 5, 2.5); g.fill();
    } else this.card(g);
    g.restore();
  }
  private card(g: CanvasRenderingContext2D): void {
    g.fillStyle = this.phase === 'ready' ? 'rgba(244,252,253,0.62)' : 'rgba(244,252,253,0.82)'; roundRect(g, 26, 16, LW - 52, LH - 32, 12); g.fill();
    if (this.phase === 'ready') { text(g, this.title ?? this.game.name, LW / 2, 34, 15); if (this.maker) text(g, `${this.maker}さんの ゲーム`, LW / 2, 52, 10); text(g, this.game.hint, LW / 2, 66, 9); g.fillStyle = PAL.pink; roundRect(g, 66, 76, LW - 132, 24, 12); g.fill(); text(g, T.start, LW / 2, 88, 12, '#ffffff'); if (this.best > 0) text(g, `${T.best} ${this.best}`, LW / 2, 108, 9); return; }
    text(g, `${T.score} ${this.game.score()}`, LW / 2, 36, 16); const x = this.game.extra(); if (x) text(g, x, LW / 2, 56, 11);
    text(g, this.newBest ? T.newBest : `${T.best} ${this.best}`, LW / 2, 74, 10, this.newBest ? PAL.coral : PAL.ink); g.fillStyle = PAL.pink; roundRect(g, 66, 84, LW - 132, 22, 11); g.fill(); text(g, T.again, LW / 2, 95, 11, '#ffffff');
  }
  /** canvas pixels -> logical units (the inverse of the scaling in draw) */
  toLogical(px: number, py: number, w: number, h: number): { x: number; y: number } { const s = Math.min(w / LW, h / LH); return { x: (px - (w - LW * s) / 2) / s, y: (py - (h - LH * s) / 2) / s }; }
  get remaining(): number { return Math.max(0, this.game.duration - this.t); }
}
