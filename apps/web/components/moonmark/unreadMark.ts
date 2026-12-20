/**
 * The unread-message mark (owner 12/20: the flat red speech-bubble badge is "ダサい"): six hand-painted variants that fit the Moon (lavender / cream / silver / pale gold,
 * brush numerals, no emoji, no glow, no icon glyphs). This file is the pure part (registry, count formatting, layout numbers); the painting is in markAtlas.ts,
 * the React part in UnreadMark.tsx. `?unread=1..6` picks the variant in the Moon screens (default 1 until the owner chooses).
 */
export type UnreadVariant = 1 | 2 | 3 | 4 | 5 | 6;
export const DEFAULT_VARIANT: UnreadVariant = 1;
/** the biggest count shown as a plain numeral; more is "9+" */
export const COUNT_MAX = 9;
/** variant 4: how many moon-phase dabs are shown before the brushed "+N" takes over */
export const DAB_MAX = 3;

export type VariantInfo = {
  id: UnreadVariant;
  key: 'crescent' | 'seal' | 'letter' | 'phases' | 'cloud' | 'ribbon';
  name: string;
  /** one line for the lab */
  note: string;
  /** the mark's box in CSS px at scale 1 (iPad at plaza distance) */
  w: number;
  h: number;
  /** plaza anchor: x offset in friend heights from the head centre, y offset (down) from the head top, and where the box sits (cx = -0.5 centres it on the anchor, 0 = box starts at it) */
  anchor: { dx: number; dy: number; cx: number };
  /** the idle motion: bob distance (px), tilt range (deg), period (s) */
  idle: { dy: number; r0: number; r1: number; dur: number };
};

export const UNREAD_VARIANTS: readonly VariantInfo[] = [
  { id: 1, key: 'crescent', name: '三日月', note: 'ふとい三日月の くぼみに かずを かく', w: 54, h: 54, anchor: { dx: 0.25, dy: 0.2, cx: 0 }, idle: { dy: 3, r0: -4, r1: 3, dur: 3.2 } },
  { id: 2, key: 'seal', name: 'ふうろう', note: 'ふでの しみで できた ふうろうの はん', w: 48, h: 48, anchor: { dx: 0.25, dy: 0.2, cx: 0 }, idle: { dy: 2, r0: -2, r1: 2, dur: 3.6 } },
  { id: 3, key: 'letter', name: 'おてがみ', note: 'リボンで むすんだ おりがみの おてがみ', w: 60, h: 60, anchor: { dx: 0.25, dy: 0.2, cx: 0 }, idle: { dy: 3, r0: -7, r1: -2, dur: 3.0 } },
  { id: 4, key: 'phases', name: '月のみち', note: '3つまでは 月のかたちの ぽち、4つから ふでの +', w: 84, h: 30, anchor: { dx: 0, dy: 0.1, cx: -0.5 }, idle: { dy: 3, r0: 0, r1: 0, dur: 2.8 } },
  { id: 5, key: 'cloud', name: 'くも', note: 'にじむ すいさいの ふきだしぐも', w: 68, h: 54, anchor: { dx: 0.22, dy: 0.2, cx: 0 }, idle: { dy: 3, r0: -5, r1: -1, dur: 3.4 } },
  { id: 6, key: 'ribbon', name: 'リボン', note: 'ふでの ひとはけの リボンが かずを はこぶ', w: 80, h: 54, anchor: { dx: 0.2, dy: 0.2, cx: 0 }, idle: { dy: 2, r0: -3, r1: 3, dur: 3.8 } },
];

export function variantInfo(v: UnreadVariant): VariantInfo {
  return UNREAD_VARIANTS[v - 1];
}

/** ?unread=1..6 (anything else = the default) */
export function variantFrom(raw: string | number | null | undefined): UnreadVariant {
  const n = typeof raw === 'number' ? raw : Number(raw ?? '');
  return Number.isInteger(n) && n >= 1 && n <= 6 ? (n as UnreadVariant) : DEFAULT_VARIANT;
}

/** the variant the current page asks for (client only; the server and a missing query give the default) */
export function variantFromUrl(): UnreadVariant {
  if (typeof window === 'undefined') return DEFAULT_VARIANT;
  try { return variantFrom(new URLSearchParams(window.location.search).get('unread')); } catch { return DEFAULT_VARIANT; }
}

/** the numeral glyphs for a count: 0 / negative / NaN = none (no mark), 1..9 as is, 10 and more = "9" + "+" */
export function countGlyphs(n: number): string[] {
  if (!Number.isFinite(n) || n < 1) return [];
  const c = Math.floor(n);
  return c > COUNT_MAX ? [String(COUNT_MAX), '+'] : [String(c)];
}

/** the text form ("" / "7" / "9+") for labels and tests */
export function countText(n: number): string {
  return countGlyphs(n).join('');
}

/**
 * variant 4: up to DAB_MAX dabs, one per message; above that DAB_MAX dabs and a brushed "+N" of the rest (N capped at 9, so 13 or more reads "+9").
 */
export function phaseLayout(n: number): { dabs: number; plus: string[] } {
  if (!Number.isFinite(n) || n < 1) return { dabs: 0, plus: [] };
  const c = Math.floor(n);
  if (c <= DAB_MAX) return { dabs: c, plus: [] };
  return { dabs: DAB_MAX, plus: ['+', String(Math.min(9, c - DAB_MAX))] };
}

/** the spoken form for aria-label */
export function markLabel(n: number): string {
  const c = Math.floor(n);
  return c > COUNT_MAX ? `みどくのメッセージ ${COUNT_MAX}けんいじょう` : `みどくのメッセージ ${c}けん`;
}
