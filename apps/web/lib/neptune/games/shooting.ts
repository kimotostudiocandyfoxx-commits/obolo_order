import type { Art } from './art';
import { Fx } from './fx';
import { clamp, LH, LW, PAL, pearl, rng, roundRect, sea, type Ctl, type GameSound, type MiniGame } from './types';

/**
 * SHOOTING: あわうち (bubble shooting, gentle). The little shooter floats at the left and blows soap bubbles to the right at the jellies drifting by. Up / down (or drag a finger up and down) moves it, A (or tap) blows a bubble. A bubble that reaches a jelly makes it pop into
 * sparkles (+10; the golden one +30; a chain of hits in a row adds a little). The little fish are friends: a bubble just bounces off them and only the chain is lost. Nothing is ever lost otherwise: jellies that float away are simply gone. 75 seconds.
 */
export const SHOOT = { x: 22, speed: 150, cooldown: 0.32, r: 9, maxBubbles: 5, duration: 75 } as const;
type Jelly = { x: number; y: number; vx: number; color: number; gold: boolean; bob: number; hp: number };
type Fish = { x: number; y: number; vx: number; kind: number };
type Shot = { x: number; y: number; vx: number; vy: number };
export class BubbleShoot implements MiniGame {
  readonly genre = 'shooting' as const; readonly name = 'あわうち'; readonly hint = 'うえ した で ねらって あわを ぷくっ'; readonly duration = SHOOT.duration;
  y = LH / 2; cd = 0; pts = 0; chain = 0; bestChain = 0; hits = 0; time = 0; jellies: Jelly[] = []; fish: Fish[] = []; shots: Shot[] = []; private rnd = rng(1); private spawnT = 0.5; private sfx: GameSound[] = []; private fx = new Fx(); private art: Art | null = null; private kick = 0;
  setArt(a: Art): void { this.art = a; }
  init(seed: number): void { this.rnd = rng(seed); this.y = LH / 2; this.cd = 0; this.pts = 0; this.chain = 0; this.bestChain = 0; this.hits = 0; this.time = 0; this.jellies = []; this.fish = []; this.shots = []; this.spawnT = 0.5; this.sfx = []; this.fx.clear(); this.kick = 0; }
  fire(): boolean { if (this.cd > 0 || this.shots.length >= SHOOT.maxBubbles) return false; this.shots.push({ x: SHOOT.x + 10, y: this.y, vx: SHOOT.speed, vy: 0 }); this.cd = SHOOT.cooldown; this.kick = 1; this.sfx.push('bubble'); return true; }
  private spawn(): void {
    const lv = clamp(this.time / SHOOT.duration, 0, 1), y = 24 + this.rnd() * (LH - 48);
    if (this.rnd() < 0.2) this.fish.push({ x: LW + 10, y, vx: -(28 + this.rnd() * 18), kind: Math.floor(this.rnd() * 3) }); else this.jellies.push({ x: LW + 12, y, vx: -(14 + this.rnd() * 10 + lv * 10), color: Math.floor(this.rnd() * 3), gold: this.rnd() < 0.09, bob: this.rnd() * 6, hp: 1 });
    this.spawnT = 0.9 - lv * 0.35 + this.rnd() * 0.5;
  }
  update(dt: number, c: Ctl): void {
    this.fx.update(dt); this.time += dt; this.cd = Math.max(0, this.cd - dt); this.kick = Math.max(0, this.kick - dt * 6);
    const dir = (c.down ? 1 : 0) - (c.up ? 1 : 0); if (dir) this.y += dir * 80 * dt; else if (c.pointer.down) this.y += clamp(c.pointer.y - this.y, -90 * dt, 90 * dt); this.y = clamp(this.y, 16, LH - 16);
    if (c.hit.a || c.hit.b || c.pointer.pressed) this.fire();
    this.spawnT -= dt; if (this.spawnT <= 0) this.spawn();
    for (const j of this.jellies) j.x += j.vx * dt; for (const f of this.fish) f.x += f.vx * dt;
    for (const s of this.shots) { s.x += s.vx * dt; s.y += s.vy * dt; }
    for (const s of this.shots) {
      for (const f of this.fish) if (s.vx > 0 && Math.hypot(s.x - f.x, s.y - f.y) < 9) { s.vx = -s.vx * 0.6; s.vy = (s.y < f.y ? -1 : 1) * 40; if (this.chain > 0) this.fx.float(f.x, f.y - 8, 'ともだち！', '#ffffff'); this.chain = 0; this.sfx.push('poyo'); }
      for (const j of this.jellies) if (j.hp > 0 && Math.hypot(s.x - j.x, s.y - (j.y + Math.sin(this.time * 2 + j.bob) * 2)) < SHOOT.r + 3) { j.hp = 0; s.x = -99; this.chain++; this.bestChain = Math.max(this.bestChain, this.chain); this.hits++; const gain = (j.gold ? 30 : 10) + Math.min(10, this.chain - 1) * 2; this.pts += gain; this.sfx.push(j.gold ? 'chime' : 'pop'); this.fx.burst(j.x, j.y, j.gold ? PAL.lamp : [PAL.pink, PAL.lilac, PAL.aqua][j.color], 9, 45, 'star'); this.fx.float(j.x, j.y - 10, `+${gain}`, '#ffffff'); }
    }
    this.jellies = this.jellies.filter((j) => j.hp > 0 && j.x > -16); this.fish = this.fish.filter((f) => f.x > -16); this.shots = this.shots.filter((s) => s.x > 0 && s.x < LW + 12 && s.y > -5 && s.y < LH + 5);
  }
  score(): number { return this.pts; }
  done(): boolean { return false; }
  extra(): string { return `${this.hits} ぴき ぽん！・つづけて ${this.bestChain}`; }
  sounds(): GameSound[] { const s = this.sfx; this.sfx = []; return s; }
  draw(g: CanvasRenderingContext2D): void {
    sea(g, this.time, '#a9e0e8', '#8fa0e0');
    for (const f of this.fish) { if (!this.art?.draw(g, `fish${f.kind}`, f.x, f.y, 16, undefined, 0, true)) { g.fillStyle = [PAL.coral, PAL.lilac, PAL.foam][f.kind]; g.beginPath(); g.ellipse(f.x, f.y, 7, 4.5, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(f.x + 5, f.y); g.lineTo(f.x + 11, f.y - 4); g.lineTo(f.x + 11, f.y + 4); g.closePath(); g.fill(); g.fillStyle = '#3a3340'; g.beginPath(); g.arc(f.x - 3.5, f.y - 1, 0.9, 0, Math.PI * 2); g.fill(); } }
    for (const j of this.jellies) {
      const y = j.y + Math.sin(this.time * 2 + j.bob) * 2; if (this.art?.draw(g, `jelly${j.gold ? 3 : j.color}`, j.x, y, 22)) continue;
      g.fillStyle = j.gold ? PAL.lamp : [PAL.pink, PAL.lilac, PAL.aqua][j.color]; g.beginPath(); g.arc(j.x, y, SHOOT.r, Math.PI, 0); g.lineTo(j.x + SHOOT.r, y + 2); g.lineTo(j.x - SHOOT.r, y + 2); g.closePath(); g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 2; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(j.x + k * 4, y + 2); g.quadraticCurveTo(j.x + k * 4 + Math.sin(this.time * 3 + k) * 3, y + 8, j.x + k * 4, y + 13); g.stroke(); }
      g.fillStyle = '#3a3340'; g.beginPath(); g.arc(j.x - 3, y - 2, 1, 0, Math.PI * 2); g.arc(j.x + 3, y - 2, 1, 0, Math.PI * 2); g.fill();
    }
    for (const s of this.shots) { g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.5; g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.arc(s.x, s.y, 4, 0, Math.PI * 2); g.fill(); g.stroke(); }
    const sq = 1 + this.kick * 0.15; if (!this.art?.drawHero(g, SHOOT.x, this.y, 20, 0, sq, 2 - sq)) { pearl(g, SHOOT.x, this.y, 8, PAL.pink); }
    if (this.cd > 0) { g.fillStyle = 'rgba(255,255,255,0.5)'; roundRect(g, SHOOT.x - 9, this.y + 12, 18 * (1 - this.cd / SHOOT.cooldown), 2.5, 1.2); g.fill(); }
    this.fx.draw(g);
  }
}
