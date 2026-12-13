import type { BrushPlanet } from '@/lib/brush/palette';

/**
 * Client 2026-12-13 (ホーム第3弾：メンバーの色一色だと安っぽい): the homes' ink is painted mostly in the planet's own colours,
 * with the member's colour only mixed in a little — a few dabs leaning toward it, never a mark in their colour alone.
 *  moon: silver, pale violet, moonlight blue, a touch of gold
 *  jupiter: calm browns and ambers · mercury: layered watery blues and teals · venus: white and greys
 *  uranus: round pastels · neptune: pale aqua and pearl · pluto: icy lavender · saturn: gold and violet
 */
export const INK_PALETTES: Record<BrushPlanet, readonly string[]> = {
  moon: ['#eef0f8', '#c9b8ff', '#a996f2', '#7d6fd8', '#9fb8ff', '#6f8fe8', '#d6dbea', '#f1d58e'],
  jupiter: ['#7a4e2c', '#9a6437', '#b9813f', '#d9a04f', '#ecc07a', '#f6deb0'],
  mercury: ['#24508f', '#3a78b8', '#5aa7d6', '#4fc1b9', '#94dfd9', '#d6f0ff', '#2f6f8f'],
  venus: ['#ffffff', '#f3f1f6', '#dedbe4', '#c4c0cd', '#a7a3b2', '#fbeee2'],
  uranus: ['#ffc8dd', '#ffafcc', '#bde0fe', '#a2d2ff', '#cdb4db', '#caffbf', '#fdffb6'],
  neptune: ['#d9f6ff', '#bfe9ff', '#8fd3ff', '#9ad7e0', '#e8ddff', '#f4fbff'],
  pluto: ['#efeaff', '#d9ccff', '#b8c4ff', '#a7b4ff', '#c8e4ff', '#f6f8ff'],
  saturn: ['#fff1cc', '#f7d58b', '#e9b85a', '#c9a6ff', '#9a7fd0', '#6e58a8'],
  mars: ['#ffe0a8', '#ffc46b', '#ff8a4c', '#e86a3c', '#7a4fa8'],
};

const hex = (c: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};

/** a mix of two #rrggbb colours (k: 0 → a, 1 → b); a colour it cannot read is left out (a) */
export function mixHex(a: string, b: string, k: number): string {
  const x = hex(a);
  const y = hex(b);
  if (!x || !y) return a;
  const t = Math.max(0, Math.min(1, k));
  return `#${[0, 1, 2].map((i) => Math.round(x[i]! + (y[i]! - x[i]!) * t).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * One member's ink set on a planet: the planet's colours, plus ONE colour leaning half-way toward the member's (so roughly
 * one dab in seven or eight carries a hint of them). No member colour: the planet's colours alone.
 */
export function inkSet(planet: BrushPlanet, member?: string | null): string[] {
  const base = [...(INK_PALETTES[planet] ?? INK_PALETTES.moon)];
  if (!member || !hex(member)) return base;
  // the hint sits between the planet's middle colour and the member's
  const mid = base[Math.floor(base.length / 2)]!;
  return [...base, mixHex(mid, member, 0.55)];
}

/** the planet-only share of a set (the colours the member's hint did not touch) — for tests and the review */
export const memberShare = (set: readonly string[], planet: BrushPlanet) => 1 - set.filter((c) => (INK_PALETTES[planet] ?? []).includes(c)).length / set.length;
