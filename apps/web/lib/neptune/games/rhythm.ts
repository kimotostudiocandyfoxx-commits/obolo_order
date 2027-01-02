import type { Art } from './art';
import { Fx } from './fx';
import { clamp, LH, LW, PAL, pearl, rng, roundRect, sea, text, type Ctl, type GameSound, type MiniGame } from './types';

/**
 * RHYTHM: あわのリズム (shell taps on the beat). Little shells float from the right towards the ring on the left, on three rows. Tap the row (up / A / down, or touch the row) just as a shell reaches the ring. Perfect = +10, good = +5, and every 5 in a
 * row adds 1 more. The beat is kept by the app's own soft sounds (a thump on the first beat of every bar, ticks on the others); nothing new is played. 100 beats at 100 BPM = about a minute. The chart is made from the seed.
 */
export const BEAT = { bpm: 100, beats: 100, countIn: 4, speed: 110, ringX: 44, travel: 1.7, perfect: 0.07, good: 0.16, rows: 3, rowH: 27, y0: 24 } as const;
export const SEC = 60 / BEAT.bpm;
export type Note = { t: number; lane: number; state: 0 | 1 | 2 | 3 }; // 0 waiting, 1 good, 2 perfect, 3 missed
/** the chart: a shell on most beats, more and faster as the song goes; lanes drift so no lane is forgotten; repeatable from the seed */
export function makeChart(seed: number): Note[] {
  const r = rng(seed), notes: Note[] = []; let lane = 1;
  for (let b = 0; b < BEAT.beats; b++) {
    const bar = Math.floor(b / 4), beat = b % 4, heat = clamp(bar / 20, 0, 1); let p = bar < 2 ? (beat % 2 === 0 ? 1 : 0) : bar < 6 ? 0.85 : 1;
    if (r() < p || beat === 0) { lane = r() < 0.55 ? lane : Math.floor(r() * BEAT.rows); notes.push({ t: (BEAT.countIn + b) * SEC, lane, state: 0 }); }
    if (bar >= 8 && beat !== 3 && r() < 0.3 * heat + 0.1) { lane = Math.floor(r() * BEAT.rows); notes.push({ t: (BEAT.countIn + b + 0.5) * SEC, lane, state: 0 }); }
    p = 0;
  }
  return notes.sort((a, c) => a.t - c.t);
}
export class ShellBeat implements MiniGame {
  readonly genre = 'rhythm' as const; readonly name = 'あわのリズム'; readonly hint = 'かいがらが わに きたら タップ'; readonly duration = 120;
  notes: Note[] = []; song = -BEAT.countIn * SEC; pts = 0; combo = 0; best = 0; perfect = 0; good = 0; miss = 0; private beatIdx = -BEAT.countIn - 1; private sfx: GameSound[] = []; private flash: { t: number; lane: number; kind: number } = { t: -9, lane: 0, kind: 0 }; private pulse = 0; private fx = new Fx(); private art: Art | null = null;
  setArt(a: Art): void { this.art = a; }
  init(seed: number): void { this.notes = makeChart(seed); this.song = -BEAT.countIn * SEC; this.pts = 0; this.combo = 0; this.best = 0; this.perfect = 0; this.good = 0; this.miss = 0; this.beatIdx = -BEAT.countIn - 1; this.sfx = []; this.fx.clear(); this.flash = { t: -9, lane: 0, kind: 0 }; }
  /** a tap on one row: the waiting shell of that row nearest the ring, if within the good window */
  hitLane(lane: number): 0 | 1 | 2 {
    let pick: Note | null = null; for (const n of this.notes) if (n.lane === lane && n.state === 0 && Math.abs(n.t - this.song) <= BEAT.good && (!pick || Math.abs(n.t - this.song) < Math.abs(pick.t - this.song))) pick = n;
    if (!pick) return 0; const d = Math.abs(pick.t - this.song), perfect = d <= BEAT.perfect; pick.state = perfect ? 2 : 1; this.combo++; this.best = Math.max(this.best, this.combo); this.pts += (perfect ? 10 : 5) + Math.floor(this.combo / 5);
    if (perfect) this.perfect++; else this.good++; this.sfx.push(perfect ? 'pop' : 'bubble'); if (this.combo > 0 && this.combo % 10 === 0) this.sfx.push('chime'); this.flash = { t: this.song, lane, kind: perfect ? 2 : 1 }; const y = BEAT.y0 + lane * BEAT.rowH + BEAT.rowH / 2; this.fx.burst(BEAT.ringX, y, perfect ? '#fff7cf' : PAL.pink, perfect ? 9 : 5, 38, perfect ? 'star' : 'dot'); this.fx.float(BEAT.ringX + 34, y - 12, perfect ? 'パーフェクト' : 'グッド', '#ffffff'); return perfect ? 2 : 1;
  }
  update(dt: number, c: Ctl): void {
    this.fx.update(dt); this.song += dt; const bi = Math.floor(this.song / SEC); if (bi !== this.beatIdx) { this.beatIdx = bi; this.pulse = this.song; const k = ((bi % 4) + 4) % 4; if (bi < BEAT.countIn + BEAT.beats) this.sfx.push(k === 0 ? 'thump' : 'tick'); }
    if (c.hit.up) this.hitLane(0); if (c.hit.a || c.hit.b || c.hit.left || c.hit.right) this.hitLane(1); if (c.hit.down) this.hitLane(2);
    if (c.pointer.pressed) { const l = Math.floor((c.pointer.y - BEAT.y0) / BEAT.rowH); this.hitLane(clamp(l, 0, BEAT.rows - 1)); }
    for (const n of this.notes) if (n.state === 0 && this.song > n.t + BEAT.good) { n.state = 3; this.miss++; this.combo = 0; }
  }
  score(): number { return this.pts; }
  done(): boolean { const last = this.notes[this.notes.length - 1]; return !!last && this.song > last.t + 1.4; }
  extra(): string { return `パーフェクト ${this.perfect}・グッド ${this.good}・ミス ${this.miss}`; }
  sounds(): GameSound[] { const s = this.sfx; this.sfx = []; return s; }
  draw(g: CanvasRenderingContext2D): void {
    sea(g, this.song, '#bfe8f0', '#a9b0ea'); const beat = (this.song - this.pulse) / SEC, pulse = beat >= 0 && beat < 0.25 ? 1 - beat * 4 : 0; g.fillStyle = `rgba(255,255,255,${0.08 + pulse * 0.12})`; g.fillRect(0, 0, LW, LH);
    for (let l = 0; l < BEAT.rows; l++) { const y = BEAT.y0 + l * BEAT.rowH + BEAT.rowH / 2; g.fillStyle = 'rgba(255,255,255,0.25)'; roundRect(g, 8, y - 10, LW - 16, 20, 10); g.fill(); if (!this.art?.draw(g, 'ring', BEAT.ringX, y, 24 + pulse * 3)) { g.strokeStyle = PAL.pearl; g.lineWidth = 2; g.beginPath(); g.arc(BEAT.ringX, y, 10 + pulse * 1.5, 0, Math.PI * 2); g.stroke(); } }
    for (const n of this.notes) { if (n.state === 1 || n.state === 2) continue; const x = BEAT.ringX + (n.t - this.song) * BEAT.speed; if (x > LW + 10 || x < -10) continue; const y = BEAT.y0 + n.lane * BEAT.rowH + BEAT.rowH / 2;
      g.globalAlpha = n.state === 3 ? 0.3 : 1; if (this.art?.draw(g, ['shell-pink', 'shell-lilac', 'shell-aqua'][n.lane], x, y, 20)) { g.globalAlpha = 1; continue; } g.fillStyle = [PAL.pink, PAL.lilac, PAL.aqua][n.lane]; g.beginPath(); g.moveTo(x - 8, y + 6); g.quadraticCurveTo(x - 10, y - 8, x, y - 8); g.quadraticCurveTo(x + 10, y - 8, x + 8, y + 6); g.closePath(); g.fill(); g.strokeStyle = PAL.pearl; g.lineWidth = 1; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(x, y + 5); g.lineTo(x + k * 5, y - 6); g.stroke(); } g.globalAlpha = 1; }
    const f = this.song - this.flash.t; if (f >= 0 && f < 0.35) { const y = BEAT.y0 + this.flash.lane * BEAT.rowH + BEAT.rowH / 2; pearl(g, BEAT.ringX, y, 10 + f * 30, 'rgba(255,255,255,0.5)'); }
    this.fx.draw(g);
    if (this.combo >= 3) text(g, `${this.combo} れんぞく`, LW - 46, LH - 16, 10, '#ffffff');
    if (this.song < 0) text(g, String(Math.ceil(-this.song / SEC)), LW / 2, LH / 2, 24, '#ffffff');
  }
}
