import { NAME_CHARS } from './storyVoice';

/**
 * Client decision 2026-11-29 (M-R350): the 呼び名 told to OBOLON may have kanji; then a reading in katakana is asked
 * with it. The name is always shown as written; every voice made from it reads the reading.
 */

/** kanji (and the marks written with them: 々 〆 ヶ) */
const KANJI = /[\p{Script=Han}々〆ヶ]/u;
export const hasKanji = (s: string) => KANJI.test(s);

/** hiragana → katakana (the rest as it is): typed in the reading field */
export const toKatakana = (s: string) => s.replace(/[ぁ-ゖゝゞ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

/** a reading: katakana (ー・ and spaces too) */
export const READING_CHARS = /^[\p{Script=Katakana}ーｰ・ 　]+$/u;
export const NAME_READING_MAX = 40;
export const readingOk = (s: string) => READING_CHARS.test(s.trim()) && s.trim().length <= NAME_READING_MAX;

/** the name's own characters: as before (hiragana, katakana, English…), and kanji now */
const NAME_WITH_KANJI = new RegExp(`^(?:${NAME_CHARS.source.slice(1, -1)}|[\\p{Script=Han}々〆ヶ])+$`, 'u');

/**
 * The 呼び名 (and its reading) can be kept: kanji → a katakana reading is needed; without kanji the reading is not asked
 * (hiragana / katakana / English names are read as written).
 */
export function nameWithReadingOk(name: string, reading?: string | null): boolean {
  const n = name.trim();
  if (!n) return false;
  if (!hasKanji(n)) return NAME_CHARS.test(n);
  return NAME_WITH_KANJI.test(n) && !!reading && readingOk(reading);
}

/** the reading as kept: katakana, trimmed; null when there is none or the name needs none */
export function cleanReading(name: string, reading?: string | null): string | null {
  const r = toKatakana(reading ?? '').trim();
  return hasKanji(name) && r && readingOk(r) ? r : null;
}

/** what a voice reads for the name: its reading when there is one */
export const spokenName = (name: string, reading?: string | null) => (reading?.trim() ? reading.trim() : name);

/**
 * Words to be read aloud with a member's written name in them: each written name with a reading is replaced by it
 * (longest first), so a kanji name is never read wrongly. A 呼び方 that is not the name (「〇〇って呼んで」 with kanji)
 * has no reading and stays as written.
 */
export function readNamesAloud(text: string, names: { name: string; reading?: string | null }[]): string {
  const list = names.filter((n) => n.name.trim() && n.reading?.trim() && n.reading.trim() !== n.name.trim()).sort((a, b) => b.name.length - a.name.length);
  let out = text;
  for (const n of list) out = out.split(n.name.trim()).join(n.reading!.trim());
  return out;
}
