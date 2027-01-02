import type { Art } from './art';
import { Fx } from './fx';
import { clamp, LH, LW, PAL, pearl, rng, roundRect, type Ctl, type GameSound, type MiniGame } from './types';

/**
 * RACE: かめさんレース (turtle lane race). Four turtles swim four lanes to the finish banner. Up / down (or tap a lane) changes lane; A (or tap your own lane) spends a pearl for a dash. Rocks slow you down, pearls fill the dash meter (three at most).
 * The three other turtles swim at their own pace and keep the race close. A round is about a minute: score = 100 x places beaten + 100 - seconds (never below 0) + 10 per pearl.
 */
export const COURSE = { length: 2300, lanes: 4, laneH: 22, y0: 17, base: 36, dash: 1.8, dashSec: 1.2, slow: 0.45, slowSec: 1.0, px: 64 } as const;
export type Item = { x: number; lane: number; got: boolean };
type Cpu = { x: number; lane: number; pace: number; phase: number; done: number };
export class TurtleRace implements MiniGame {
  readonly genre = 'race' as const; readonly name = 'かめさんレース'; readonly hint = 'うえ した で レーンを かえて ゴールへ'; readonly duration = 120;
  x = 0; lane = 1; time = 0; energy = 0; dashT = 0; slowT = 0; grace = 0; pearls = 0; place = 0; finished = false; finishTime = 0; after = 0; rocks: Item[] = []; gems: Item[] = []; cpus: Cpu[] = []; private sfx: GameSound[] = []; private wobble = 0; private fx = new Fx(); private art: Art | null = null;
  setArt(a: Art): void { this.art = a; }
  init(seed: number): void {
    const r = rng(seed); this.x = 0; this.lane = 1; this.time = 0; this.energy = 0; this.dashT = 0; this.slowT = 0; this.grace = 0; this.pearls = 0; this.place = 0; this.finished = false; this.finishTime = 0; this.after = 0; this.sfx = []; this.fx.clear();
    this.rocks = []; this.gems = []; for (let x = 180; x < COURSE.length - 120;) { this.rocks.push({ x, lane: Math.floor(r() * COURSE.lanes), got: false }); x += 100 + r() * 130; }
    for (let x = 130; x < COURSE.length - 60;) { const lane = Math.floor(r() * COURSE.lanes); if (!this.rocks.some((k) => Math.abs(k.x - x) < 40 && k.lane === lane)) this.gems.push({ x, lane, got: false }); x += 70 + r() * 90; }
    this.cpus = [0, 1, 2, 3].filter((l) => l !== 1).map((lane, i) => ({ x: 0, lane, pace: [1.0, 0.975, 0.95][i], phase: r() * 6, done: 0 }));
  }
  private setLane(l: number): void { const n = clamp(l, 0, COURSE.lanes - 1); if (n !== this.lane) { this.lane = n; this.sfx.push('whoosh'); } }
  private dash(): void { if (this.energy > 0 && this.dashT <= 0) { this.energy--; this.dashT = COURSE.dashSec; this.sfx.push('jump'); this.fx.burst(COURSE.px, this.laneY(this.lane), '#fff7cf', 8, 40, 'star'); } }
  private laneY(l: number): number { return COURSE.y0 + l * COURSE.laneH + COURSE.laneH / 2; }
  update(dt: number, c: Ctl): void {
    this.fx.update(dt); if (this.finished) { this.after += dt; this.runCpus(dt); return; }
    this.time += dt; this.wobble += dt;
    if (c.hit.up) this.setLane(this.lane - 1); if (c.hit.down) this.setLane(this.lane + 1); if (c.hit.a || c.hit.b) this.dash();
    if (c.pointer.pressed) { const l = Math.floor((c.pointer.y - COURSE.y0) / COURSE.laneH); if (l >= 0 && l < COURSE.lanes) { if (l === this.lane) this.dash(); else this.setLane(l); } }
    this.dashT = Math.max(0, this.dashT - dt); this.slowT = Math.max(0, this.slowT - dt); this.grace = Math.max(0, this.grace - dt);
    const sp = COURSE.base * (this.dashT > 0 ? COURSE.dash : 1) * (this.slowT > 0 ? COURSE.slow : 1); this.x += sp * dt;
    for (const k of this.rocks) if (!k.got && k.lane === this.lane && Math.abs(k.x - this.x) < 7 && this.grace <= 0) { k.got = true; this.slowT = COURSE.slowSec; this.grace = COURSE.slowSec + 0.5; this.sfx.push('thump'); this.fx.burst(COURSE.px + 8, this.laneY(this.lane), '#c9d2e6', 8, 35); }
    for (const k of this.gems) if (!k.got && k.lane === this.lane && Math.abs(k.x - this.x) < 8) { k.got = true; this.pearls++; this.energy = Math.min(3, this.energy + 1); this.sfx.push('chime'); this.fx.sparkle(COURSE.px, this.laneY(this.lane) - 6); this.fx.float(COURSE.px, this.laneY(this.lane) - 14, '+10', PAL.lamp); }
    this.runCpus(dt);
    if (this.x >= COURSE.length) { this.finished = true; this.finishTime = this.time; this.place = 1 + this.cpus.filter((q) => q.x >= COURSE.length).length; this.sfx.push(this.place === 1 ? 'chime' : 'poyo'); this.fx.burst(COURSE.px + 20, this.laneY(this.lane), '#fff7cf', 14, 60, 'star'); }
  }
  private runCpus(dt: number): void {
    for (const q of this.cpus) { if (q.x >= COURSE.length) continue; const band = q.x - this.x > 110 ? 0.93 : q.x - this.x < -110 ? 1.05 : 1; q.x += COURSE.base * q.pace * band * (1 + 0.05 * Math.sin(this.time * 0.8 + q.phase)) * dt; if (q.x >= COURSE.length) q.done = this.time; }
  }
  /** the player's place by position right now (1 = first) */
  rank(): number { return this.finished ? this.place : 1 + this.cpus.filter((q) => q.x > this.x).length; }
  score(): number { const p = this.rank(); return (5 - p) * 100 * (this.finished ? 1 : 0.4) + (this.finished ? Math.max(0, Math.round(100 - this.finishTime)) : 0) + this.pearls * 10; }
  done(): boolean { return this.finished && this.after > 1.1; }
  extra(): string { const p = this.rank(); return this.finished ? `${p}いで ゴール！ ${this.finishTime.toFixed(1)}びょう` : `${p}いで じかんぎれ`; }
  sounds(): GameSound[] { const s = this.sfx; this.sfx = []; return s; }
  private turtle(g: CanvasRenderingContext2D, x: number, lane: number, shell: string, me: boolean, idx = 0): void {
    const y = COURSE.y0 + lane * COURSE.laneH + COURSE.laneH / 2, kick = Math.sin(this.wobble * 9 + lane) * 1.6; const bob = Math.sin(this.wobble * 6 + lane * 2) * 0.8;
    if (this.art?.draw(g, `turtle${idx}`, x + 2, y + bob, 25)) { if (me) { if (!this.art.drawHero(g, x, y - 11 + bob, 15)) { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x - 3, y - 14); g.lineTo(x + 3, y - 14); g.lineTo(x, y - 10); g.closePath(); g.fill(); } } return; } g.fillStyle = '#9fcf9a'; g.beginPath(); g.ellipse(x + 9, y, 4.5, 3.4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x - 3, y + 5 + kick, 4, 1.8, 0.4, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(x + 3, y + 5 - kick, 4, 1.8, -0.3, 0, Math.PI * 2); g.fill(); g.fillStyle = shell; g.beginPath(); g.ellipse(x, y, 9, 6.4, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(x - 2, y - 2, 4, 2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a3340'; g.beginPath(); g.arc(x + 10.5, y - 1, 0.9, 0, Math.PI * 2); g.fill(); if (me && !this.art?.drawHero(g, x, y - 11, 15)) { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x - 3, y - 12); g.lineTo(x + 3, y - 12); g.lineTo(x, y - 8); g.closePath(); g.fill(); }
  }
  draw(g: CanvasRenderingContext2D): void {
    const cam = this.x - COURSE.px, sx = (x: number): number => x - cam; const L = COURSE;
    g.fillStyle = PAL.aqua; g.fillRect(0, 0, LW, LH); for (let l = 0; l < L.lanes; l++) { g.fillStyle = l % 2 ? '#a8dfd9' : '#93d2d4'; g.fillRect(0, L.y0 + l * L.laneH, LW, L.laneH); }
    g.fillStyle = PAL.sand; g.fillRect(0, L.y0 + L.lanes * L.laneH, LW, LH); g.fillStyle = 'rgba(255,255,255,0.3)'; for (let i = 0; i < 10; i++) { const x = ((i * 77 - cam * 0.8) % (LW + 40) + LW + 40) % (LW + 40) - 20; g.beginPath(); g.arc(x, 10 + (i % 3) * 2, 2 + (i % 2), 0, Math.PI * 2); g.fill(); }
    const fx = sx(L.length); g.fillStyle = '#ffffff'; for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) g.fillRect(fx + j * 4, L.y0 + i * 7.3, 4, 7.3); if (!this.art?.draw(g, 'flag', fx - 1, L.y0 + 7, 17)) { g.fillStyle = PAL.coral; g.fillRect(fx - 1, L.y0 - 6, 2, 6); }
    for (const k of this.rocks) { const x = sx(k.x); if (x < -12 || x > LW + 12) continue; if (this.art?.draw(g, 'rock', x, L.y0 + k.lane * L.laneH + L.laneH / 2 + 1, 16)) continue; g.fillStyle = '#9aa8c8'; g.beginPath(); g.ellipse(x, L.y0 + k.lane * L.laneH + L.laneH / 2 + 2, 7, 5.5, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x - 2, L.y0 + k.lane * L.laneH + L.laneH / 2, 3, 2, 0, 0, Math.PI * 2); g.fill(); }
    for (const k of this.gems) if (!k.got) { const x = sx(k.x); if (x > -6 && x < LW + 6 && !this.art?.draw(g, 'pearl', x, L.y0 + k.lane * L.laneH + L.laneH / 2, 8)) pearl(g, x, L.y0 + k.lane * L.laneH + L.laneH / 2, 3.6, PAL.pearl); }
    for (const q of this.cpus) this.turtle(g, sx(q.x), q.lane, [PAL.lilac, PAL.lamp, PAL.foam][this.cpus.indexOf(q)], false, this.cpus.indexOf(q) + 1);
    const blink = this.grace > 0 && Math.floor(this.time * 12) % 2 === 0; if (!blink) this.turtle(g, sx(this.x), this.lane, PAL.pink, true, 0);
    if (this.dashT > 0) { g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const y = L.y0 + this.lane * L.laneH + 6 + i * 5; g.beginPath(); g.moveTo(sx(this.x) - 12, y); g.lineTo(sx(this.x) - 24 - i * 3, y); g.stroke(); } }
    this.fx.draw(g); for (let i = 0; i < 3; i++) { g.globalAlpha = i < this.energy ? 1 : 0.35; if (!this.art?.draw(g, 'star', 26 + i * 13, LH - 10, 11)) pearl(g, 26 + i * 13, LH - 10, 3.6, PAL.pearl); g.globalAlpha = 1; }
    g.fillStyle = 'rgba(255,255,255,0.45)'; roundRect(g, 66, LH - 12, LW - 96, 4, 2); g.fill(); const mark = (x: number, col: string): void => { g.fillStyle = col; g.beginPath(); g.arc(68 + clamp(x / L.length, 0, 1) * (LW - 100), LH - 10, 2.6, 0, Math.PI * 2); g.fill(); };
    for (const q of this.cpus) mark(q.x, PAL.deep); mark(this.x, PAL.pink);
  }
}
