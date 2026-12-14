import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SKY_CLOUDS } from './skyClouds';

// client 2026-12-14 (雲が少しずつ動く): every drifting cloud has its sprite, wraps off the painting's edge (never pops up
// in the open sky) and moves slowly
const pub = join(__dirname, '../../public/ac/sky');

describe('sky clouds', () => {
  for (const [p, c] of Object.entries(SKY_CLOUDS)) {
    it(`${p}: sprites, wrap and pace`, () => {
      expect(existsSync(join(pub, p, 'plate.webp'))).toBe(true);
      expect(c!.clouds.length + (c!.band ? 1 : 0)).toBeGreaterThan(0);
      for (const k of c!.clouds) {
        expect(existsSync(join(pub, p, `c${k.i}.webp`))).toBe(true);
        // the period holds the width plus the cloud: it leaves fully before it comes back in from the other side
        expect(k.period).toBeGreaterThanOrEqual(1 + k.w - 1e-6);
        // slow: at most ~6 painting px a second
        expect(k.speed).toBeGreaterThan(0);
        expect(k.speed * 1024).toBeLessThanOrEqual(6);
      }
      if (c!.band) {
        expect(existsSync(join(pub, p, 'c0.webp'))).toBe(true);
        expect(c!.band.period).toBeLessThanOrEqual(c!.band.w);
      }
    });
  }
});
