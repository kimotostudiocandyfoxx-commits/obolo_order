import type { Art } from './art';
import { Fx } from './fx';
import { clamp, LH, LW, PAL, pearl, rng, roundRect, sea, type Ctl, type GameSound, type MiniGame } from './types';

/**
 * COSY: のんびり (feed and decorate a little tank). Four small fish live in a tank. Pick a tool (food, coral, kelp, shell house, chest) with up / down (or touch the round tool buttons), move the hand with left / right (or touch the water / sand), and press A (or tap) to use it:
 * food sinks and the fish swim to eat it (+10 each, and only 6 pieces at a time, a new one every few seconds); decorations go on the sand (at most 6) and every fish that lingers near one adds a little cosy score each second. 90 seconds, nothing can go wrong.
 */
export const TANK = { sand: 100, maxDeco: 6, foodMax: 6, foodEvery: 3, duration: 90, tools: ['food', 'coral', 'kelp', 'house', 'chest'] as const } as const;
export type Tool = (typeof TANK.tools)[number];
type Fish = { x: number; y: number; vx: number; vy: number; kind: number; tx: number; ty: number; happy: number };
type Food = { x: number; y: number };
type Deco = { x: number; kind: Tool };
export class CosyTank implements MiniGame {
  readonly genre = 'sim' as const; readonly name = 'のんびり'; readonly hint = 'えさを あげて かざりを おこう'; readonly duration = TANK.duration;
  fish: Fish[] = []; food: Food[] = []; deco: Deco[] = []; tool = 0; hand = LW / 2; supply: number = TANK.foodMax; pts = 0; eaten = 0; cosy = 0; time = 0; private refill = 0; private cosyAcc = 0; private rnd = rng(1); private sfx: GameSound[] = []; private fx = new Fx(); private art: Art | null = null;
  setArt(a: Art): void { this.art = a; }
  init(seed: number): void {
    this.rnd = rng(seed); this.food = []; this.deco = []; this.tool = 0; this.hand = LW / 2; this.supply = TANK.foodMax; this.pts = 0; this.eaten = 0; this.cosy = 0; this.time = 0; this.refill = 0; this.cosyAcc = 0; this.sfx = []; this.fx.clear();
    this.fish = [0, 1, 2, 3].map((k) => ({ x: 40 + k * 50, y: 30 + this.rnd() * 40, vx: 0, vy: 0, kind: k, tx: 40 + this.rnd() * 160, ty: 25 + this.rnd() * 55, happy: 0 }));
  }
  get toolName(): Tool { return TANK.tools[this.tool]; }
  /** use the current tool at x: food drops from the top (if any is left), a decoration stands on the sand (if there is room) */
  use(x: number): boolean {
    x = clamp(x, 14, LW - 14); if (this.toolName === 'food') { if (this.supply <= 0) return false; this.supply--; this.food.push({ x, y: 22 }); this.sfx.push('bubble'); return true; }
    if (this.deco.length >= TANK.maxDeco) { this.deco.shift(); } this.deco.push({ x, kind: this.toolName }); this.sfx.push('chip'); this.fx.sparkle(x, TANK.sand - 6); return true;
  }
  update(dt: number, c: Ctl): void {
    this.fx.update(dt); this.time += dt;
    const dir = (c.right ? 1 : 0) - (c.left ? 1 : 0); this.hand = clamp(this.hand + dir * 90 * dt, 14, LW - 14);
    if (c.hit.up) this.tool = (this.tool + TANK.tools.length - 1) % TANK.tools.length; if (c.hit.down || c.hit.b) this.tool = (this.tool + 1) % TANK.tools.length; if (c.hit.a) this.use(this.hand);
    if (c.pointer.pressed) { const p = c.pointer; const bi = Math.floor((p.x - (LW - 16 - TANK.tools.length * 20)) / 20); if (p.y > 17 && p.y < 38 && bi >= 0 && bi < TANK.tools.length) this.tool = bi; else { this.hand = clamp(p.x, 14, LW - 14); this.use(this.hand); } }
    this.refill += dt; if (this.refill >= TANK.foodEvery) { this.refill = 0; if (this.supply < TANK.foodMax) this.supply++; }
    for (const f of this.food) f.y = Math.min(f.y + 16 * dt, TANK.sand - 2);
    for (const f of this.fish) {
      let target: Food | null = null, best = 1e9; for (const fd of this.food) { const d = Math.hypot(fd.x - f.x, fd.y - f.y); if (d < best) { best = d; target = fd; } }
      if (target) { f.tx = target.x; f.ty = target.y; } else if (Math.hypot(f.tx - f.x, f.ty - f.y) < 6 || this.rnd() < dt * 0.15) { const d = this.deco.length && this.rnd() < 0.5 ? this.deco[Math.floor(this.rnd() * this.deco.length)] : null; f.tx = d ? clamp(d.x + (this.rnd() - 0.5) * 30, 14, LW - 14) : 14 + this.rnd() * (LW - 28); f.ty = d ? TANK.sand - 22 - this.rnd() * 14 : 22 + this.rnd() * (TANK.sand - 38); }
      const ax = clamp(f.tx - f.x, -1, 1), ay = clamp(f.ty - f.y, -1, 1); f.vx += (ax * 26 - f.vx) * Math.min(1, dt * 2.5); f.vy += (ay * 18 - f.vy) * Math.min(1, dt * 2.5); f.x += f.vx * dt; f.y += f.vy * dt; f.happy = Math.max(0, f.happy - dt);
    }
    for (const f of this.fish) for (let i = this.food.length - 1; i >= 0; i--) if (Math.hypot(this.food[i].x - f.x, this.food[i].y - f.y) < 7) { this.fx.burst(this.food[i].x, this.food[i].y, PAL.lamp, 5, 25); this.fx.float(f.x, f.y - 8, '+10', '#ffffff'); this.food.splice(i, 1); this.pts += 10; this.eaten++; f.happy = 1.5; this.sfx.push('pop'); }
    this.cosyAcc += dt; if (this.cosyAcc >= 1) { this.cosyAcc -= 1; let n = 0; for (const f of this.fish) if (this.deco.some((d) => Math.abs(d.x - f.x) < 26 && f.y > TANK.sand - 50)) n++; if (n) { this.cosy += n; this.pts += n; } }
  }
  score(): number { return this.pts; }
  done(): boolean { return false; }
  extra(): string { return `えさ ${this.eaten} こ・のんびり ${this.cosy}`; }
  sounds(): GameSound[] { const s = this.sfx; this.sfx = []; return s; }
  private toolIcon(g: CanvasRenderingContext2D, k: Tool, x: number, y: number, s: number): void {
    const map: Record<Tool, string> = { food: 'food', coral: 'deco-coral', kelp: 'deco-kelp', house: 'deco-house', chest: 'deco-chest' }; if (this.art?.draw(g, map[k], x, y, s)) return;
    if (k === 'food') { pearl(g, x - 2, y + 1, s * 0.16, PAL.lamp); pearl(g, x + 2, y - 1, s * 0.16, PAL.pink); pearl(g, x, y + 3, s * 0.14, PAL.foam); } else if (k === 'coral') { g.strokeStyle = PAL.pink; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + s * 0.4); g.lineTo(x, y - s * 0.2); g.moveTo(x, y); g.lineTo(x - s * 0.25, y - s * 0.3); g.moveTo(x, y + 1); g.lineTo(x + s * 0.25, y - s * 0.25); g.stroke(); } else if (k === 'kelp') { g.strokeStyle = '#7fbf9a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y + s * 0.4); g.quadraticCurveTo(x - 5, y, x, y - s * 0.4); g.stroke(); } else if (k === 'house') { g.fillStyle = PAL.pearl; g.beginPath(); g.arc(x, y + 2, s * 0.32, Math.PI, 0); g.lineTo(x + s * 0.32, y + s * 0.3); g.lineTo(x - s * 0.32, y + s * 0.3); g.closePath(); g.fill(); g.fillStyle = PAL.coral; g.beginPath(); g.arc(x, y + s * 0.2, 2.6, Math.PI, 0); g.fill(); } else { g.fillStyle = '#d9b98f'; roundRect(g, x - s * 0.32, y - s * 0.15, s * 0.64, s * 0.42, 3); g.fill(); pearl(g, x, y - s * 0.15, 2.4); }
  }
  draw(g: CanvasRenderingContext2D): void {
    sea(g, this.time, '#bfe8ee', '#a4b6e6'); g.fillStyle = PAL.sand; g.fillRect(0, TANK.sand, LW, LH - TANK.sand); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, TANK.sand, LW, 2);
    for (const d of this.deco) this.toolIcon(g, d.kind, d.x, TANK.sand - 7, d.kind === 'kelp' ? 30 : 26);
    for (const fd of this.food) pearl(g, fd.x, fd.y, 2.4, PAL.lamp);
    for (const f of this.fish) {
      const dir = f.vx >= 0 ? 1 : -1; if (this.art?.draw(g, `fish${f.kind}`, f.x, f.y, 19, undefined, 0, dir < 0)) { if (f.happy > 0) pearl(g, f.x, f.y - 11, 1.8, '#ffffff'); continue; }
      g.fillStyle = [PAL.coral, PAL.lilac, PAL.foam, PAL.lamp][f.kind]; g.beginPath(); g.ellipse(f.x, f.y, 7, 4.6, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(f.x - dir * 5, f.y); g.lineTo(f.x - dir * 11, f.y - 4); g.lineTo(f.x - dir * 11, f.y + 4); g.closePath(); g.fill(); g.fillStyle = '#3a3340'; g.beginPath(); g.arc(f.x + dir * 3.5, f.y - 1, 0.9, 0, Math.PI * 2); g.fill();
    }
    // the hand: where the tool will be used
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(this.hand, 36); g.lineTo(this.hand, TANK.sand); g.stroke(); g.setLineDash([]); this.toolIcon(g, this.toolName, this.hand, 30, 18);
    // the tool buttons (round, top right, big enough to touch) and the food left
    TANK.tools.forEach((k, i) => { const x = LW - 16 - TANK.tools.length * 20 + i * 20 + 10; g.fillStyle = this.tool === i ? '#fdf6d8' : 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(x, 27, 8.5, 0, Math.PI * 2); g.fill(); if (this.tool === i) { g.strokeStyle = PAL.coral; g.lineWidth = 1.5; g.stroke(); } this.toolIcon(g, k, x, 27, 13); });
    for (let i = 0; i < TANK.foodMax; i++) pearl(g, 24 + i * 7, LH - 9, 2.4, i < this.supply ? PAL.lamp : 'rgba(255,255,255,0.3)');
    this.fx.draw(g);
  }
}
