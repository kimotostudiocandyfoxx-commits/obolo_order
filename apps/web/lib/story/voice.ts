import { obolonNamelessWords } from '@obolo/shared';

/**
 * Story voices (client plan 2026-10-13): one audio file per spoken line, named by what is said — the
 * speaker, how (〔…〕/（…）) and the words — so a line keeps its voice when lines around it change, and
 * a changed line gets a new one. Lines with names that differ per member ({name}, {neo}, …) are not
 * pre-voiced.
 */
export function voiceKey(who: string, act: string | undefined, text: string): string {
  const s = `${who}|${act ?? ''}|${text}`;
  let h1 = 2166136261;
  let h2 = 5381;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = (Math.imul(h2, 33) + c) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}

/** A line that can be voiced ahead of time: no per-member names, and words to say (「…………。」 is a silence). */
export const voiceable = (text: string) => !/\{[a-z_]+\}/.test(text) && /[\p{L}\p{N}]/u.test(text.replace(/[ー〜～]/g, ''));

/** A form named in how a line is said: （第2形態）（形態3）（二の姿） → 2 / 3 / 2; else null. */
export function formOf(act: string | undefined): number | null {
  if (!act) return null;
  const m = act.match(/(?:第\s*)?([1-9１-９一二三四五六七八九])\s*(?:形態|の姿|段階)|形態\s*([1-9１-９])/);
  if (!m) return null;
  const c = m[1] ?? m[2];
  const d = '１２３４５６７８９'.indexOf(c);
  const j = '一二三四五六七八九'.indexOf(c);
  return d >= 0 ? d + 1 : j >= 0 ? j + 1 : Number(c);
}

/**
 * A line that starts with a member's name and a pause (「{name}、\nお前は…」), or names who sent them
 * (「{inviter}から…」): the words without the name, so they can be voiced ahead of time and spoken while the member's own voice of the whole line is not made yet.
 */
export function nameRest(text: string): string | null {
  // 「{name}、\nお前は…」→「お前は…」; 「なるほど…。\n{inviter}から…招待されたのか…。」→「なるほど…。\n招待されたのか…。」
  // (an inviter's name in kanji is never voiced: the client asked for the line without it, 2026-10-22)
  // QA 6 §4-16 (M-R169): a name at the head with its pause, also 「{neo}、、、いい名前だ。」 and 「{name}か、いいな。」→「いいな。」
  const r = text.replace(/^\{[a-z_]+\}(?:か?[、,，]+\s*\n?|\n)/, '').replace(/\{[a-z_]+\}から…*/, '');
  return r !== text && voiceable(r) ? r : null;
}

/**
 * The fixed words of a line with names in it, in the order said — what plays at once while the member's own voice of the
 * whole line is not there yet (client playtest 2026-11-28: 「{name}か、いいな。」 and 「{name}、\nお前は…」 played with no
 * voice at all while the server was still making them). Each piece is pre-made like any line (story-voices.ts), under
 * voiceKey(who, undefined, piece): 「{name}か、いいな。」→ ['か、いいな。']; 「{name}、\nお前は、宇宙に、…」→
 * ['お前は、宇宙に、…']; 「次は、、、{name}だ。好きな食べ物は？」→ ['次は、、、', 'だ。好きな食べ物は？']. The inviter's name is
 * left out with its 「から…」 as before (nameRest, client 2026-10-22). [] for a line without names, or nothing to say.
 */
export function nameParts(text: string): string[] {
  if (!/\{[a-z_]+\}/.test(text)) return [];
  return text
    .replace(/\{inviter\}から…*/g, '')
    .split(/\{[a-z_]+\}/)
    .map((p) => p.replace(/^[、。,，！!？?\s]+/, '').replace(/\s+$/, ''))
    .filter(voiceable);
}

/** M-R357: an OBOLON line with {name} — its stand-in voice is decided by the table, not by the general rules here */
export const obolonNameless = (who: string, text: string) => who === 'OBOLON' && text.includes('{name}');

/**
 * The pre-made words that play for a line with names while the member's own voice of it is not made. M-R357: OBOLON's
 * {name} lines — only where the line reads naturally without the name (the table in @obolo/shared obolonNameLines), its
 * words without it; else nothing (the words are shown, no voice). Every other line with names: its fixed words
 * (nameParts, client playtest 2026-11-28).
 */
export function fallbackWords(who: string, text: string): string[] {
  if (obolonNameless(who, text)) {
    const w = obolonNamelessWords(text);
    return w ? [w] : [];
  }
  return nameParts(text);
}
