import { clamp, LH, LW, PAL, pearl, rng, roundRect, sea, type Ctl, type GameSound, type MiniGame } from './types';

/**
 * ACTION: あわジャンプ (bubble jump). A little pink jelly hops up on drifting bubbles. Left / right (or drag on the screen) steers, the hop is automatic. Bubbles: pearl white = always there, pink = pops after one hop, lilac = a spring (a big hop).
 * Pearls on the way are worth 5. The round ends when the jelly falls below the screen (or after the time limit). Score = height / 5 + pearls.
 */
export const JUMP = { g: 300, hop: 170, spring: 250, speed: 130, r: 6, bubbleW: 40, bubbleH: 5, reach: 0.62 } as const;
export type Bubble = { x: number; y: number; w: number; kind: 'pearl' | 'pink' | 'spring'; gone: boolean; gem: boolean };
export class BubbleJump implements MiniGame {
  readonly genre = 'action' as const; readonly name = 'あわジャンプ'; readonly hint = 'ひだり みぎ で あわに のって うえへ'; readonly duration = 90;
  x = LW / 2; y = 0; vy: number = JUMP.hop; cam = 0; top = 0; gems = 0; over = false; time = 0; bubbles: Bubble[] = []; next = 0; private lastX = LW / 2; private rnd = rng(1); private sfx: GameSound[] = []; private lastHop = 0;
  init(seed: number): void {
    this.rnd = rng(seed); this.x = LW / 2; this.y = 0; this.vy = JUMP.hop; this.cam = 0; this.top = 0; this.gems = 0; this.over = false; this.time = 0; this.bubbles = [{ x: LW / 2, y: -8, w: 44, kind: 'pearl', gone: false, gem: false }]; this.next = 24; this.lastX = LW / 2; this.sfx = []; this.fill();
  }
  /** vertical gap and bubble width by height: easy first, a little harder climbing */
  private fill(): void {
    while (this.next < this.cam + LH * 1.4) {
      const lv = clamp(this.next / 1500, 0, 1), gap = 22 + lv * 14 + this.rnd() * 8, w = JUMP.bubbleW - lv * 10; const r = this.rnd();
      // the main way up is always pearl / spring bubbles within one hop of each other; pink bubbles are extra (a shortcut or a trap), never the only way
      this.lastX = clamp(this.lastX + (this.rnd() - 0.5) * 2 * 46, 22, LW - 22); this.bubbles.push({ x: this.lastX, y: this.next, w, kind: r > 0.93 ? 'spring' : 'pearl', gone: false, gem: this.rnd() < 0.22 });
      if (this.rnd() < 0.1 + 0.25 * lv) this.bubbles.push({ x: 20 + this.rnd() * (LW - 40), y: this.next + (this.rnd() - 0.3) * 16, w, kind: 'pink', gone: false, gem: false });
      this.next += gap;
    }
    this.bubbles = this.bubbles.filter((b) => b.y > this.cam - 30);
  }
  update(dt: number, c: Ctl): void {
    if (this.over) return; this.time += dt;
    let dir = (c.right ? 1 : 0) - (c.left ? 1 : 0); if (!dir && c.pointer.down) dir = clamp((c.pointer.x - this.x) / 14, -1, 1);
    this.x += dir * JUMP.speed * dt; if (this.x < -4) this.x = LW + 4; if (this.x > LW + 4) this.x = -4;
    const prevY = this.y; this.vy -= JUMP.g * dt; this.y += this.vy * dt;
    if (this.vy < 0) for (const b of this.bubbles) { if (b.gone) continue; if (prevY - JUMP.r >= b.y - 1 && this.y - JUMP.r <= b.y + JUMP.bubbleH && Math.abs(this.x - b.x) <= b.w / 2 + 3) { this.hop(b); break; } }
    for (const b of this.bubbles) if (b.gem && Math.hypot(this.x - b.x, this.y - (b.y + 13)) < JUMP.r + 5) { b.gem = false; this.gems++; this.sfx.push('chime'); }
    this.top = Math.max(this.top, this.y); this.cam = Math.max(this.cam, this.y - LH * JUMP.reach); this.fill();
    if (this.y < this.cam - 8) { this.over = true; this.sfx.push('whoosh'); }
  }
  private hop(b: Bubble): void { this.vy = b.kind === 'spring' ? JUMP.spring : JUMP.hop; this.lastHop = this.time; if (b.kind === 'pink') { b.gone = true; this.sfx.push('pop'); } else this.sfx.push(b.kind === 'spring' ? 'jump' : 'bubble'); }
  score(): number { return Math.floor(this.top / 5) + this.gems * 5; }
  done(): boolean { return this.over; }
  extra(): string { return `たかさ ${Math.floor(this.top / 5)}・パール ${this.gems}`; }
  sounds(): GameSound[] { const s = this.sfx; this.sfx = []; return s; }
  draw(g: CanvasRenderingContext2D): void {
    sea(g, this.time + this.cam * 0.03);
    const sy = (y: number): number => LH - (y - this.cam);
    for (const b of this.bubbles) {
      if (b.gone) continue; const y = sy(b.y); if (y < -10 || y > LH + 10) continue; g.fillStyle = b.kind === 'pink' ? PAL.pink : b.kind === 'spring' ? PAL.lilac : PAL.pearl; roundRect(g, b.x - b.w / 2, y - JUMP.bubbleH, b.w, JUMP.bubbleH + 2, 3); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(b.x - b.w / 2 + 4, y - JUMP.bubbleH + 1, b.w * 0.3, 1.5); if (b.gem) pearl(g, b.x, sy(b.y + 13), 3.2, PAL.lamp);
    }
    const sq = clamp((this.time - this.lastHop) * 6, 0, 1), py = sy(this.y), r = JUMP.r; g.fillStyle = PAL.pink; g.beginPath(); g.ellipse(this.x, py - r, r * (1.2 - sq * 0.15), r * (0.85 + sq * 0.2), 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(this.x - r, py - r * 0.6); g.lineTo(this.x - r * 1.8, py - r * 1.2); g.lineTo(this.x - r * 1.7, py - r * 0.2); g.closePath(); g.fill(); g.fillStyle = '#3a3340'; g.beginPath(); g.arc(this.x + r * 0.45, py - r * 1.2, 1.1, 0, Math.PI * 2); g.fill();
  }
}
