import { clamp, text } from './types';

/** small juice shared by every game: round sparkle bits that drift and fade, and soft score numbers that float up (all in logical units; deterministic from a counter, no randomness outside the game) */
type Bit = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; kind: 'dot' | 'star' };
type Float = { x: number; y: number; life: number; s: string; color: string };
export class Fx {
  private bits: Bit[] = []; private floats: Float[] = []; private n = 0;
  private r(): number { this.n = (this.n * 16807 + 11) % 2147483647; return this.n / 2147483647; }
  burst(x: number, y: number, color: string, count = 8, speed = 40, kind: 'dot' | 'star' = 'dot'): void { for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2 + this.r(), v = speed * (0.5 + this.r() * 0.7); this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, life: 0.5 + this.r() * 0.3, max: 0.8, size: 1.6 + this.r() * 1.6, color, kind }); } if (this.bits.length > 120) this.bits.splice(0, this.bits.length - 120); }
  sparkle(x: number, y: number, color = '#fff7cf'): void { this.burst(x, y, color, 5, 22, 'star'); }
  float(x: number, y: number, s: string, color = '#ffffff'): void { this.floats.push({ x, y, life: 0.9, s, color }); if (this.floats.length > 12) this.floats.shift(); }
  update(dt: number): void {
    for (const b of this.bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 60 * dt; } this.bits = this.bits.filter((b) => b.life > 0);
    for (const f of this.floats) { f.life -= dt; f.y -= 16 * dt; } this.floats = this.floats.filter((f) => f.life > 0);
  }
  clear(): void { this.bits = []; this.floats = []; }
  draw(g: CanvasRenderingContext2D): void {
    for (const b of this.bits) { g.globalAlpha = clamp(b.life / b.max, 0, 1); g.fillStyle = b.color; if (b.kind === 'star') { g.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? b.size * 0.5 : b.size * 1.5, a = (k / 8) * Math.PI * 2; g.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); } g.closePath(); g.fill(); } else { g.beginPath(); g.arc(b.x, b.y, b.size, 0, Math.PI * 2); g.fill(); } }
    g.globalAlpha = 1; for (const f of this.floats) { g.globalAlpha = clamp(f.life / 0.5, 0, 1); text(g, f.s, f.x, f.y, 11, f.color); } g.globalAlpha = 1;
  }
}
