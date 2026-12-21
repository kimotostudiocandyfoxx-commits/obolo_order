/**
 * Bati chat layout lab (pure numbers, no React): the four layout patterns, the keyboard reserve, the speech shapes, the canned exchange.
 * Lab only: canned replies, no LLM, no cost. The Moon Bati picture comes from the per-planet registry: batiLook('moon') (lib/bati/looks.ts).
 */
import { batiLook } from './looks';

export type TalkLayout = 1 | 2 | 3 | 4 | 5;
export const LAYOUTS: readonly TalkLayout[] = [5, 1, 2, 3, 4];
export const LAYOUT_JA: Record<TalkLayout, string> = { 1: 'くちから', 2: 'のっかる', 3: 'そらのもじ', 4: 'くも', 5: 'おおきなふきだし' };
/** the default is 5 (rail + Bati + one big bubble with the messages inside); 1-4 stay for comparison */
export const parseLayout = (v: string | null | undefined): TalkLayout => (v === '1' ? 1 : v === '2' ? 2 : v === '3' ? 3 : v === '4' ? 4 : 5);

/** the Moon Bati picture (the winged 3D render, 967 x 768) and its mouth, fractions of the picture (x from the left, y from the top) */
export const BATI_LOOK = { src: batiLook('moon').image, ratio: 967 / 768, mouth: { x: 0.67, y: 0.55 } } as const;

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
  const k = layout === 2 ? 0.27 : layout === 3 ? 0.3 : layout === 4 ? 0.3 : layout === 5 ? 0.5 : 0.31;
  const f = Math.min(stageH * k, w * 0.5, layout === 3 ? 230 : layout === 5 ? 420 : 280);
  return Math.round(Math.max(kb ? 64 : 90, kb ? f * 0.62 : f));
}

/** the speech shapes live in lib/moonchat/bubble.ts (shared with the friend chat's big bubble) */
export { blobPath, cloudPath, tailPath, tailPathTo, tailGeometry } from '../moonchat/bubble';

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
