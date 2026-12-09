import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SpellTag } from '@obolo/shared';
import { floatLayout } from './FloatingSpell';
import { SPELL_LOOKS } from './spellLooks';

const GROUPS = ['theme', 'genre', 'mood', 'light', 'camera', 'color', 'tempo', 'purpose'] as const;
const WORDS = ['夜の海', 'ポップ', 'きらきら', '月明かり', 'ドローン', '群青', 'ゆったり', '曲のMV'];
const mixed = (n: number): SpellTag[] => Array.from({ length: n }, (_, i) => ({ ja: WORDS[i % 8] + (i >= 8 ? String(i) : ''), en: `w${i}`, group: GROUPS[i % 8] }));
const boxes = (l: ReturnType<typeof floatLayout>) => [...l.at.values()].map((p) => ({ l: p.x - p.w / 2, r: p.x + p.w / 2, t: p.y, b: p.y + p.h }));

describe('client 2026-12-09 (v2): the charms on the magic circle', () => {
  it('4, 9 and 16 words of every look: inside the phone, never overlapping, tall enough for the ×', () => {
    for (const look of SPELL_LOOKS)
      for (const n of [4, 9, 16]) {
        const l = floatLayout(look, mixed(n), 390);
        expect(l.at.size).toBe(n);
        const b = boxes(l);
        for (const x of b) expect(Math.max(-x.l, x.r), `${look} ${n}`).toBeLessThanOrEqual(195);
        // each box keeps ~5px of glow padding top and bottom and 3px a side: the plates themselves never cross
        for (let i = 0; i < b.length; i++)
          for (let j = i + 1; j < b.length; j++) {
            const crossed = Math.min(b[i].r, b[j].r) - Math.max(b[i].l, b[j].l) > 8 && Math.min(b[i].b, b[j].b) - Math.max(b[i].t, b[j].t) > 12;
            expect(crossed, `${look} ${n}: ${i}×${j}`).toBe(false);
          }
        // the × medallion's 30px touch area sits on a charm at least this tall
        for (const p of l.at.values()) expect(p.h).toBeGreaterThanOrEqual(32);
      }
  });
  it('the words that say what it is are larger and stand on the inner ring', () => {
    const l = floatLayout('tenfu', mixed(9), 390);
    expect(l.at.get('w0')?.size).toBe('key');
    expect(l.at.get('w2')?.size).not.toBe('key');
    expect(l.at.get('w0')?.row).toBe(0);
  });
  it('a long spell shrinks its details before it overlaps (16 words: some minis)', () => {
    const l = floatLayout('rune', mixed(16), 390);
    expect([...l.at.values()].some((p) => p.size === 'mini')).toBe(true);
  });
  it('no vertical writing anywhere (translations read across)', () => {
    const src = readFileSync(new URL('./spellCharm.tsx', import.meta.url), 'utf8');
    expect(src).not.toMatch(/writingMode/);
  });
});
