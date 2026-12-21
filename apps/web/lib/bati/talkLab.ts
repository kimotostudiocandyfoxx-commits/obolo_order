/**
 * Bati chat layout lab (pure numbers, no React): the four layout patterns, the keyboard reserve, the speech shapes, the canned exchange.
 * Lab only: canned replies, no LLM, no cost. The Moon Bati picture comes from the per-planet registry: batiLook('moon') (lib/bati/looks.ts).
 */
import { batiLook } from './looks';
import { cornerInset } from '../moonchat/bubble';

/** the thread search field in the history drawer: hidden until it works (see BATI-TALK-MAKE.md 'Thread search (later, P4)'); no dead controls in the Bati chat */
export const SHOW_THREAD_SEARCH = false;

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
/** layout 5 message text: ONE constant for the size of the text inside the small message bubbles (owner 12/21: smaller again, 0.78 x) */
export const INSIDE_TEXT_SCALE = 0.78;
export const INSIDE_LINE_HEIGHT = 1.3;
/** body text in the conversation: a cleaner rounded face, a little heavier, a touch wider, a thinner edge (the hand-lettered face stays for names and titles) */
export const INSIDE_FONT = "'M PLUS Rounded 1c', 'Zen Maru Gothic', system-ui, sans-serif";
export const INSIDE_LETTER_SPACING = '0.04em';
export const insideBase = (w: number, kb: boolean) => Math.max(17, Math.round(textBase(w, kb) * INSIDE_TEXT_SCALE * 10) / 10);

/** layout 5 background bubble and Bati: 'overlap' = the big bubble reaches the bottom edge and Bati is drawn over its left/lower edge; 'inside' = one big soft cloud contains Bati (lower left) and the messages (upper right) */
export type Fit = 'beside' | 'overlap' | 'inside';
/** default 'beside' (owner 12/21: the earlier look): Bati on the left, one big bubble to its right with the tail to his mouth, no overlap */
export const parseFit = (v: string | null | undefined): Fit => (v === 'overlap' ? 'overlap' : v === 'inside' ? 'inside' : 'beside');
export type FitGeo = { bubble: { left: number; top: number; right: number; bottom: number }; bati: { left: number; bottom: number }; pad: { top: number; right: number; bottom: number; left: number } };
/** pixel boxes in STAGE coordinates (origin top-left of the stage; a negative bottom reaches into the composer's band down to the screen's bottom edge) */
function fitRaw(fit: Fit, o: { w: number; stageH: number; compH: number; landscape: boolean; railW: number; stripH: number; figW: number; figH: number }): FitGeo {
  if (fit === 'beside') {
    if (o.landscape) {
      const batiLeft = o.railW + 8;
      return { bubble: { left: batiLeft + o.figW + 30, top: 6, right: 14, bottom: 10 }, bati: { left: batiLeft, bottom: 6 }, pad: { top: 22, right: 24, bottom: 22, left: 26 } };
    }
    // portrait / phone: the strip, the bubble across the width, Bati below it at the left (the tail goes down to his mouth)
    return { bubble: { left: 12, top: o.stripH + 2, right: 12, bottom: o.figH + 22 }, bati: { left: 14, bottom: 6 }, pad: { top: 20, right: 22, bottom: 20, left: 22 } };
  }
  const down = -(o.compH - 6); // the bubble reaches the bottom edge of the screen
  if (o.landscape) {
    const batiLeft = o.railW + 8;
    const left = fit === 'overlap' ? batiLeft + o.figW * 0.6 : o.railW + 4;
    const batiX = fit === 'overlap' ? batiLeft : o.railW + 34;
    const padLeft = fit === 'overlap' ? o.figW * 0.4 + 22 : batiX - left + o.figW + 22;
    return { bubble: { left, top: 4, right: 10, bottom: down }, bati: { left: batiX, bottom: 6 }, pad: { top: 24, right: 26, bottom: o.compH + 8, left: padLeft } };
  }
  // portrait / phone: the bubble spans the width under the strip; Bati stands at the lower left, the messages above his head
  const padBottom = o.compH + o.figH + 14; // the text stays above Bati's head
  return { bubble: { left: fit === 'overlap' ? 8 : 4, top: o.stripH + 2, right: fit === 'overlap' ? 8 : 4, bottom: down }, bati: { left: fit === 'overlap' ? 8 : 16, bottom: 6 }, pad: { top: 20, right: 20, bottom: padBottom, left: 20 } };
}

export function fitGeometry(fit: Fit, o: Parameters<typeof fitRaw>[1]): FitGeo {
  const g = fitRaw(fit, o);
  // the text area's corners must stay inside the painted shape (superellipse / cloud with its wobble): never less than the corner inset
  const bw = o.w - g.bubble.left - g.bubble.right, bh = o.stageH - g.bubble.top - g.bubble.bottom;
  const ins = cornerInset(bw, bh, fit === 'inside' ? { p: 2.6, path: 18, rough: 0.04 } : {});
  if (fit === 'beside') return { ...g, pad: { top: Math.max(g.pad.top, ins), right: Math.max(g.pad.right, ins), bottom: Math.max(g.pad.bottom, ins), left: Math.max(g.pad.left, ins) } };
  return { ...g, pad: { top: Math.max(g.pad.top, ins), right: Math.max(g.pad.right, ins), bottom: g.pad.bottom, left: Math.max(g.pad.left, ins) } };
}

/** the figure's height in a stage of `stageH` (stage = screen minus top bar, composer and the keyboard reserve) */
export function figureHeight(layout: TalkLayout, stageH: number, w: number, kb: boolean): number {
  const k = layout === 2 ? 0.27 : layout === 3 ? 0.3 : layout === 4 ? 0.3 : layout === 5 ? 0.5 : 0.31;
  const f = Math.min(stageH * k, w * (layout === 5 && w < 900 ? 0.42 : 0.5), layout === 3 ? 230 : layout === 5 ? 420 : 280);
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
/** Bati's first line when the chat opens (owner 12/21: exactly this, the ♪ is his; the voice path drops ♪ in cleanForSpeech) */
export const OPENING_LINE = 'やっほ♪なにしたい？';
export const SCRIPT: readonly TalkStep[] = [
  { at: 0.3, kind: 'bati', text: OPENING_LINE },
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
