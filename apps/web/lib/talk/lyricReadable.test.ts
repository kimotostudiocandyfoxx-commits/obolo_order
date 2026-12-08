import { describe, expect, it } from 'vitest';
import { lyricWays } from './lyricWays';

/**
 * client 2026-12-09 polish rule: a word is never unreadable for longer than ~250 ms — every entrance's opacity is at
 * least .8 by then (its first animation; a per-character way: its first character). Read from the ways' own CSS.
 */
function readableAt(css: string): number | null {
  const m = /animation:\s*([a-zA-Z0-9]+)\s+([0-9.]+)s/.exec(css);
  if (!m) return null;
  const [, name, dur] = m;
  const kf = new RegExp(`@keyframes ${name}\\s*\\{([\\s\\S]*?)\\}\\s*\\}`).exec(css)?.[1] ?? '';
  // each stop: "<pct>% , <pct>% { … }" (from = 0, to = 100)
  const stops: { at: number; op: number | null }[] = [];
  for (const s of kf.matchAll(/((?:from|to|[0-9.]+%)(?:\s*,\s*(?:from|to|[0-9.]+%))*)\s*\{([^}]*)\}/g)) {
    const op = /opacity:\s*([0-9.]+)/.exec(s[2]);
    for (const p of s[1].split(',')) {
      const t = p.trim();
      stops.push({ at: t === 'from' ? 0 : t === 'to' ? 100 : parseFloat(t), op: op ? parseFloat(op[1]) : null });
    }
  }
  stops.sort((a, b) => a.at - b.at);
  // no opacity anywhere: fully visible from the start
  if (!stops.some((s) => s.op != null)) return 0;
  // the first stop at or above .8 (an unstated first stop counts as visible)
  const first = stops.find((s) => s.op == null ? s.at === 0 : s.op >= 0.8);
  return first ? (first.at / 100) * parseFloat(dur) : parseFloat(dur);
}

describe('every entrance is readable within ~250 ms', () => {
  it('(the reader itself: a slow fade is caught)', () => {
    expect(readableAt('.cl-x { animation: clX 1s ease both; } @keyframes clX { 0% { opacity: 0; } 90% { opacity: 1; } 100% { opacity: 1; } }')).toBeCloseTo(0.9);
    expect(readableAt('.cl-y { animation: clY .4s ease both; } @keyframes clY { from { opacity: 0; } 50% { opacity: .9; } to { opacity: 1; } }')).toBeCloseTo(0.2);
  });
  for (const w of lyricWays()) {
    it(w.id, () => {
      const t = readableAt(w.css);
      expect(t, `${w.id}: no animation found`).not.toBeNull();
      expect(t!, `${w.id} is readable only after ${Math.round(t! * 1000)} ms`).toBeLessThanOrEqual(0.25);
    });
  }
});
