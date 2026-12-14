import { BRUSH_PALETTES, type BrushPlanet } from '@/lib/brush/palette';

/**
 * The brush UI kit's colours, one set per planet (client 2026-12-14: その惑星に合った方向性). Built from the planet's brush
 * palette (lib/brush/palette.ts — the same golds, violets and blues the home's ink effects use), so a button on Mars is
 * sunset gold on violet night ink and the same button on Neptune is sea-light on deep blue. Ink only: no glow, no neon.
 *  - ink: the deep paint of a panel / a quiet button (the palette's shade, pushed towards night)
 *  - inkSoft: the same, see-through (over the painting)
 *  - light: the main stroke (a chosen chip, a primary button)
 *  - accent: the second warm note (a seal, a progress fill)
 *  - glint: the brightest touch (stars of the press splash)
 *  - text: words on ink; textOnLight: words on the light stroke
 */
export type UiPlanet = BrushPlanet | 'earth';

export interface UiTokens {
  planet: UiPlanet;
  ink: string;
  inkSoft: string;
  /** a lifted ink: a secondary button / an unchosen chip over a panel of `ink` (still night, but readable against it) */
  inkLift: string;
  light: string;
  accent: string;
  glint: string;
  text: string;
  textDim: string;
  textOnLight: string;
}

const hex = (s: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(s.trim());
  const n = m ? parseInt(m[1], 16) : 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};
const toHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

/** a + (b − a)·t in sRGB (enough for ink tones) */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export function rgba(c: string, a: number): string {
  const [r, g, b] = hex(c);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** relative luminance (WCAG) */
export function luminance(c: string): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hex(c);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** WCAG contrast ratio of two colours */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const NIGHT = '#0b0716';
const TEXT = '#fff8ea';

/** the shade lifted towards the light as far as the words on it stay readable (WCAG AA 4.5 : 1), at most 28 % */
function liftOf(shade: string, light: string): string {
  for (let k = 0.28; k > 0; k -= 0.02) {
    const c = mix(shade, light, k);
    if (contrast(TEXT, c) >= 4.6) return c;
  }
  return shade;
}

/** Earth (the start, the settings) has no brush palette of its own: the Moon's silver on a warmer night */
const EARTH = { light: '#f3e6c8', glow: '#fffaf0', shade: '#3a3466', accent: '#9fd8c8' };

export function uiTokens(planet: UiPlanet = 'moon'): UiTokens {
  const p = planet === 'earth' ? EARTH : (BRUSH_PALETTES[planet] ?? BRUSH_PALETTES.moon);
  const ink = mix(p.shade, NIGHT, 0.55);
  return {
    planet,
    ink,
    inkSoft: rgba(ink, 0.78),
    inkLift: liftOf(p.shade, p.light),
    light: p.light,
    accent: p.accent,
    glint: p.glow,
    text: TEXT,
    textDim: 'rgba(255, 248, 234, 0.72)',
    // the light stroke is pale on every planet: the words on it are the planet's own night ink (never pure black)
    textOnLight: mix(p.shade, NIGHT, 0.7),
  };
}

/** the tokens as CSS custom properties (set once on the kit's root: every part reads var(--bu-…)) */
export function uiVars(t: UiTokens, scale = 1): Record<string, string> {
  return {
    '--bu-ink': t.ink,
    '--bu-ink-soft': t.inkSoft,
    '--bu-ink-lift': t.inkLift,
    '--bu-light': t.light,
    '--bu-accent': t.accent,
    '--bu-glint': t.glint,
    '--bu-text': t.text,
    '--bu-text-dim': t.textDim,
    '--bu-text-on-light': t.textOnLight,
    '--bu': String(Math.round(scale * 1000) / 1000),
  };
}

/** the kit's fonts: the 筆 chat's brush face for titles and calls to action, the app's own for small words */
export const BRUSH_FACE = "'Yuji Syuku', 'Shippori Mincho B1', 'Shippori Mincho', serif";
export const PLAIN_FACE = "'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', 'Hiragino Sans', system-ui, sans-serif";
