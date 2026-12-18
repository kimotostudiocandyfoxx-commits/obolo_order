/** Colour sets for the meadow cut-in's brush sweep (5 tones: base, mid, light, highlight, streak). `?cutcol=<name>` picks one; default gold. */
export type Tones = [string, string, string, string, string];
export const CUT_COLOURS = ['gold', 'honey', 'coral', 'lilac', 'sky', 'mint', 'ink', 'rose', 'accent'] as const;
export type CutColour = (typeof CUT_COLOURS)[number];
export const DEFAULT_CUT_COLOUR: CutColour = 'gold';

export const PALETTES: Record<Exclude<CutColour, 'accent'>, { label: string; tones: Tones }> = {
  gold: { label: '金 (アンティークゴールド)', tones: ['#C98F2E', '#D9A94B', '#E8C468', '#F3DC9A', '#B97F26'] },
  honey: { label: 'はちみつ (あたたかい黄)', tones: ['#D99A2B', '#E7B341', '#F2CB66', '#FAE3A0', '#C9851F'] },
  coral: { label: 'サンゴ', tones: ['#D9674F', '#E5826A', '#F0A08A', '#F9C9B8', '#C4533C'] },
  lilac: { label: 'ライラック', tones: ['#8E72C4', '#A68CD6', '#BFA9E6', '#DDD0F4', '#7A5FB0'] },
  sky: { label: '空いろ', tones: ['#4E9BD0', '#6CB2E0', '#8CC8EE', '#BCE2F8', '#3C86BA'] },
  mint: { label: 'ミント', tones: ['#4FAE8C', '#6BC4A2', '#8BD6B9', '#BDEBD9', '#3C9877'] },
  ink: { label: '墨 (こんいろ)', tones: ['#1E2A44', '#2C3B5C', '#3D5078', '#5A7099', '#141C30'] },
  rose: { label: 'さくら', tones: ['#D9708F', '#E68AA5', '#F0A8BC', '#F9D0DB', '#C45A79'] },
};

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a: string, b: string, t: number) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));

/** the tapped friend's tree accent, pulled halfway to antique gold so the band stays warm and readable (never too dark or too neon) */
export function accentTones(accent: string): Tones {
  const a = /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#E8C468';
  const base = mix(a, '#C98F2E', 0.5);
  return [mix(base, '#6b4a1a', 0.12), base, mix(base, '#FFF3C8', 0.28), mix(base, '#FFF8E0', 0.55), mix(base, '#6b4a1a', 0.3)];
}

export function cutColourOf(search: string): CutColour {
  const v = new URLSearchParams(search).get('cutcol');
  return (CUT_COLOURS as readonly string[]).includes(v ?? '') ? (v as CutColour) : DEFAULT_CUT_COLOUR;
}
export function tonesOf(c: CutColour, accent = '#E8C468'): Tones {
  return c === 'accent' ? accentTones(accent) : PALETTES[c].tones;
}
