import { fmtBytes, type Usage } from '@/lib/moon3d/collectionModel';

/**
 * The BAG (ふくろ) metaphor (owner 2026-12-21): the user's storage is shown as a fluffy bag that fills up, never as 'storage' and never as MB / GB in the main UI.
 * The number is 'わり' (割, tenths): 7わり = 70 % of the bag the user pays for. Under 1 割 = 'ほんの すこし', full = 'いっぱい'. MB / GB only behind 'くわしく' in the bag card.
 * Pure helpers (tested); the drawing is components/bluena/BagMeter.tsx.
 */
export const GRACE_DAYS = 30;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** used / paid, 0 when nothing is paid */
export const ratioOf = (usedBytes: number, paidBytes: number) => (paidBytes > 0 ? usedBytes / paidBytes : usedBytes > 0 ? 2 : 0);

/** the label of a fill: '7わり', 'ほんの すこし' (under 1 割), 'からっぽ', 'いっぱい' (from 9.5 割 on, and when over) */
export function wariLabel(ratio: number): string {
  if (ratio <= 0) return 'からっぽ';
  if (ratio < 0.1) return 'ほんの すこし';
  const w = Math.round(ratio * 10);
  return w >= 10 ? 'いっぱい' : `${w}わり`;
}
/** the header text next to the bag: 'ふくろ 7わり' */
export const bagLine = (u: Usage) => `ふくろ ${wariLabel(ratioOf(u.usedBytes, u.paidBytes))}`;
/** the card sentence */
export function cardText(u: Usage): string {
  const l = wariLabel(ratioOf(u.usedBytes, u.paidBytes));
  if (l === 'いっぱい') return 'いま はらっている ふくろは いっぱい です';
  if (l === 'からっぽ') return 'いま はらっている ふくろは からっぽ です';
  return `いま はらっている ふくろの おおきさの ${l} です`;
}
/** over quota: how many 割 must go before making works again (at least 1) */
export const overWari = (u: Usage) => Math.max(1, Math.ceil(ratioOf(u.overBytes, u.paidBytes) * 10 - 1e-9));
export const overLine = (u: Usage) => `ふくろが いっぱい です。あと ${overWari(u)}わり ぶん へらすと また つくれます`;
/** the same words in the 'making is blocked' notice */
export const blockedLine = overLine;
/** the grace period in 'にち' */
export const graceLine = (daysLeft = GRACE_DAYS) => `せいりの きげんは あと ${Math.max(0, Math.ceil(daysLeft))}にち`;
/** the confirm sheet line: the bag before and after the delete */
export const afterLine = (usedBytes: number, freedBytes: number, paidBytes: number) => `ふくろが ${wariLabel(ratioOf(usedBytes, paidBytes))} → ${wariLabel(ratioOf(Math.max(0, usedBytes - freedBytes), paidBytes))} に なります`;
/** the 'くわしく' line (the ONLY place with MB / GB) */
export const detailLine = (u: Usage) => `${fmtBytes(u.usedBytes)} / ${fmtBytes(u.paidBytes)}`;

/** 1..5 small dots under an item in edit mode: how much of the bag this item takes (0 = nothing to show) */
export const DOT_STEPS = [0.01, 0.03, 0.08, 0.15] as const;
export function dotsOf(bytes: number, paidBytes: number): number {
  if (!(bytes > 0)) return 0;
  const r = ratioOf(bytes, paidBytes);
  return 1 + DOT_STEPS.filter((s) => r >= s).length;
}

/** the drawn fill 0..1 (a little is always visible when there is something) and the colour: pale pink when low, richer when high */
export const bagFill = (ratio: number) => (ratio <= 0 ? 0 : clamp(ratio, 0.07, 1));
const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
export function fillColor(ratio: number): string {
  const t = clamp(ratio, 0, 1), a = [250, 214, 224], b = [224, 104, 150];
  return `#${[0, 1, 2].map((i) => lerp(a[i], b[i], t).toString(16).padStart(2, '0')).join('')}`;
}
export type BagVariant = 1 | 2 | 3;
export const bagVariantFrom = (q: string | null | undefined): BagVariant => (q === '1' ? 1 : q === '3' ? 3 : 2);
