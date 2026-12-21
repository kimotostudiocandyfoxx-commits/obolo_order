/**
 * Bati chat layout lab (pure numbers, no React): the four layout patterns, the keyboard reserve, the speech shapes, the canned exchange.
 * Lab only: canned replies, no LLM, no cost. The Moon Bati picture is the owner's reference cut-out (/lab/moon/bati-original.webp).
 * NOTE: the per-planet Bati look registry (lib/bati/looks.ts, another branch) is not on this base; BATI_LOOK is a tiny local stand-in.
 */
export type TalkLayout = 1 | 2 | 3 | 4;
export const LAYOUTS: readonly TalkLayout[] = [1, 2, 3, 4];
export const LAYOUT_JA: Record<TalkLayout, string> = { 1: 'くちから', 2: 'のっかる', 3: 'そらのもじ', 4: 'くも' };
export const parseLayout = (v: string | null | undefined): TalkLayout => (v === '2' ? 2 : v === '3' ? 3 : v === '4' ? 4 : 1);

export const BATI_LOOK = { src: '/lab/moon/bati-original.webp', ratio: 476 / 446, /** the mouth, fractions of the picture (x from the left, y from the top) */ mouth: { x: 0.5, y: 0.59 } } as const;

/** what Bati says aloud: ONLY her chat sentences (never your own lines, price / result card text or numbers) */
export function spokenText(it: { kind: string; text?: string }, clean: (t: string) => string | null): string | null {
  return it.kind === 'bati' && typeof it.text === 'string' ? clean(it.text) : null;
}

/** ---- the keyboard ---- */
export type VV = { height: number; offsetTop: number } | null;
/**
 * How many px at the bottom of the screen the on-screen keyboard (probably) covers.
 * - docked keyboard: visualViewport shrinks -> innerHeight - (vv.height + vv.offsetTop) (only counted above 80 px: browser bars are not a keyboard)
 * - split / floating keyboard on iPad: the viewport does NOT shrink; when an input is focused we assume the lower `assume` of the screen is covered
 *   (the composer then rides at that height, the figure shrinks and the latest text stays in the upper part)
 * - `fake` (lab): a simulated inset.
 */
export function keyboardReserve(o: { innerH: number; vv: VV; focused: boolean; fake?: number; assume?: number }): number {
  if (o.fake && o.fake > 0) return Math.round(o.fake);
  const shrunk = o.vv ? Math.max(0, o.innerH - (o.vv.height + o.vv.offsetTop)) : 0;
  if (shrunk > 80) return Math.round(shrunk);
  if (o.focused) return Math.round(o.innerH * (o.assume ?? 0.42));
  return 0;
}

/** ---- sizes ---- */
export const TOP_H = 56;
export const composerHeight = (kb: boolean) => (kb ? 72 : 124);
export const textBase = (w: number, kb: boolean) => Math.max(18, (w >= 900 ? 34 : w >= 600 ? 30 : 25) - (kb ? 4 : 0));
/** the figure's height in a stage of `stageH` (stage = screen minus top bar, composer and the keyboard reserve) */
export function figureHeight(layout: TalkLayout, stageH: number, w: number, kb: boolean): number {
  const k = layout === 2 ? 0.27 : layout === 3 ? 0.3 : layout === 4 ? 0.3 : 0.31;
  const f = Math.min(stageH * k, w * 0.5, layout === 3 ? 230 : 280);
  return Math.round(Math.max(kb ? 64 : 90, kb ? f * 0.62 : f));
}

/** ---- speech shapes (SVG paths in px) ---- */
function rng(seed: number) { let s = seed * 2654435761 >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const sup = (a: number, p: number) => Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / p);
const sup2 = (a: number, p: number) => Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / p);
const f1 = (n: number) => Math.round(n * 10) / 10;

/** a soft hand-drawn closed shape (rounded-rectangle-ish with a little wobble) filling w x h inside `pad` */
export function blobPath(w: number, h: number, o: { seed?: number; n?: number; rough?: number; pad?: number; p?: number } = {}): string {
  const n = o.n ?? 20, r = rng(o.seed ?? 1), pad = o.pad ?? 4, rough = o.rough ?? 0.035, p = o.p ?? 3.2;
  const rx = w / 2 - pad, ry = h / 2 - pad;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, j = 1 + (r() - 0.5) * 2 * rough;
    return [w / 2 + sup(a, p) * rx * j, h / 2 + sup2(a, p) * ry * j] as const;
  });
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d + 'Z';
}
/** a cloud: round scallops along a rounded rectangle (the bumps are circular arcs bulging outward) */
export function cloudPath(w: number, h: number, o: { bumps?: number; pad?: number; p?: number } = {}): string {
  const n = Math.max(6, o.bumps ?? 14), pad = o.pad ?? 16, p = o.p ?? 2.6;
  const rx = w / 2 - pad, ry = h / 2 - pad;
  const pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [w / 2 + sup(a, p) * rx, h / 2 + sup2(a, p) * ry] as const; });
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], c = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const r = Math.max(2, (c / 2) * 1.55);
    d += `A${f1(r)} ${f1(r)} 0 0 1 ${f1(b[0])} ${f1(b[1])}`;
  }
  return d + 'Z';
}
/** the tail: a soft wedge from the bubble's lower edge (centre x, width `base`) to the point (the mouth) */
export function tailPath(from: { x: number; y: number }, to: { x: number; y: number }, base: number): string {
  const a = { x: from.x - base / 2, y: from.y }, b = { x: from.x + base / 2, y: from.y };
  const m = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  return `M${f1(a.x)} ${f1(a.y)}Q${f1(m.x - base * 0.1)} ${f1(m.y)} ${f1(to.x)} ${f1(to.y)}Q${f1(m.x + base * 0.2)} ${f1(m.y)} ${f1(b.x)} ${f1(b.y)}Z`;
}

/** ---- the canned exchange ---- */
export type TalkStep =
  | { at: number; kind: 'bati'; text: string }
  | { at: number; kind: 'me'; text: string }
  | { at: number; kind: 'price'; mana: number; what: string }
  | { at: number; kind: 'ok' }
  | { at: number; kind: 'result'; title: string };
export const SCRIPT: readonly TalkStep[] = [
  { at: 0.3, kind: 'bati', text: 'やあ！ なにを つくろうか？' },
  { at: 2.0, kind: 'me', text: 'ねこの えを つくって' },
  { at: 2.35, kind: 'bati', text: 'いいね。つきあかりの ねこを かくよ。' },
  { at: 4.0, kind: 'price', mana: 20, what: 'ねこの え' },
  { at: 5.0, kind: 'ok' },
  { at: 5.3, kind: 'bati', text: 'つくるね。まってて。' },
  { at: 6.5, kind: 'result', title: 'つきよのねこ' },
];
export const SCRIPT_END = 7.6;
export const CANNED = ['うん、いいよ。', 'もうすこし くわしく おしえてくれる？', 'それ、たのしそう。', 'わかった。よういするね。'] as const;
export const cannedReply = (n: number): string => CANNED[((n % CANNED.length) + CANNED.length) % CANNED.length];
export const CARD_REPLY = 'これを もとに つくる？ ひとこと おしえてね。';
