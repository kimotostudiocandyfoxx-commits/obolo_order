import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { LABEL_OF_GENRE, SATURN_TEX, SHIPPED_SIZE, SKY_SPAN, TEX_BUDGET_MB, TIER_CAP, cappedSize, cellRect, estimateMB, tierMemMB, type TexKey } from '../../components/saturn/saturnTextures';
import { SATURN_GENRES_LOCAL } from './config';
import { PERF, DPR_CAP, createProbe, lowerTier, pushFrame } from './perfTier';

const file = (k: TexKey) => resolve(__dirname, '../../public', SATURN_TEX[k].replace(/^\//, ''));
/** the pixel size of a webp (VP8 lossy, VP8L lossless or VP8X extended) */
const webpSize = (f: string): [number, number] => { const b = readFileSync(f); const t = b.toString('ascii', 12, 16); if (t === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; if (t === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; } return [1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16))]; };
describe('Saturn Tier A art: shipped files and the texture budget (owner 2026-12-30)', () => {
  it('every file exists at the documented size and stays small (each <= 300 KB, all together <= 1.3 MB)', () => { let total = 0; for (const k of Object.keys(SATURN_TEX) as TexKey[]) { const sz = statSync(file(k)).size; total += sz; expect(sz).toBeLessThan(300 * 1024); expect(webpSize(file(k))).toEqual(SHIPPED_SIZE[k]); } expect(total).toBeLessThan(1.3 * 1024 * 1024); });
  it('the sky strip is wide and seamless-ready (aspect >= 5, power-friendly width) and one repeat covers SKY_SPAN rad', () => { const [w, h] = SHIPPED_SIZE.sky; expect(w / h).toBeGreaterThan(5); expect(SKY_SPAN).toBeGreaterThan(2); expect(SKY_SPAN).toBeLessThan(Math.PI * 2); });
  it('the texture memory (with mipmaps) fits the budget per tier: high <= 24 MB, mid <= 14 MB, low <= 8 MB; lower tiers are strictly smaller', () => { expect(tierMemMB('high')).toBeLessThanOrEqual(TEX_BUDGET_MB); expect(tierMemMB('mid')).toBeLessThanOrEqual(14); expect(tierMemMB('low')).toBeLessThanOrEqual(8); expect(tierMemMB('mid')).toBeLessThan(tierMemMB('high')); expect(tierMemMB('low')).toBeLessThan(tierMemMB('mid')); for (const k of Object.keys(SHIPPED_SIZE) as TexKey[]) { expect(TIER_CAP.low[k]).toBeLessThanOrEqual(TIER_CAP.mid[k]); expect(TIER_CAP.mid[k]).toBeLessThanOrEqual(TIER_CAP.high[k]); } });
  it('capped sizes keep the aspect and never grow; the estimate counts mipmaps', () => { expect(cappedSize(3072, 572, 1536)).toEqual([1536, 286]); expect(cappedSize(512, 512, 1024)).toEqual([512, 512]); expect(estimateMB(1024, 1024)).toBeCloseTo(5.36, 1); });
  it('atlas cells: 3 x 2 grids tile the unit square without overlap, inset a little', () => { const seen: [number, number][] = []; for (let i = 0; i < 6; i++) { const [u, v, du, dv] = cellRect(3, 2, i); expect(du).toBeCloseTo(1 / 3 - 0.008, 6); expect(dv).toBeCloseTo(1 / 2 - 0.008, 6); expect(u).toBeGreaterThanOrEqual(0); expect(v).toBeGreaterThanOrEqual(0); expect(u + du).toBeLessThanOrEqual(1); expect(v + dv).toBeLessThanOrEqual(1); seen.push([Math.round(u * 3), Math.round(v * 2)]); } expect(new Set(seen.map((s) => s.join())).size).toBe(6); });
  it('every genre has one of the 4 labels', () => { for (const g of SATURN_GENRES_LOCAL) expect([0, 1, 2, 3]).toContain(LABEL_OF_GENRE[g.id]); expect(new Set(Object.values(LABEL_OF_GENRE)).size).toBe(4); });
});
describe('Saturn FPS probe (visual plan 0g)', () => {
  const run = (ms: number, frames: number) => { const p = createProbe(); let down = 0; for (let i = 0; i < frames; i++) if (pushFrame(p, ms / 1000) === 'down') down++; return down; };
  it('a smooth 60 fps never downgrades; a slow 20 fps does; a verdict has a cooldown (not every window)', () => { expect(run(16.7, 2000)).toBe(0); expect(run(50, 2000)).toBeGreaterThanOrEqual(2); expect(run(50, PERF.warmFrames + PERF.windowFrames + 5)).toBe(1); expect(run(50, 2000)).toBeLessThanOrEqual(Math.floor(2000 / (PERF.windowFrames + PERF.cooldownFrames))); });
  it('spikes (a tab switch) are ignored; the tier only steps down and stops at low; the pixel ratio cap falls with the tier', () => { const p = createProbe(); for (let i = 0; i < 400; i++) expect(pushFrame(p, i % 20 === 0 ? 1.5 : 0.0167)).toBeNull(); expect(lowerTier('high')).toBe('mid'); expect(lowerTier('mid')).toBe('low'); expect(lowerTier('low')).toBeNull(); expect(DPR_CAP.low).toBeLessThan(DPR_CAP.mid); expect(DPR_CAP.mid).toBeLessThan(DPR_CAP.high); });
});
