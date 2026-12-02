import { MAGIC, magicLearnedCaption, magicLearnedLine, SPELLBOOK_DAY, VOICE_MAGIC_WHAT, type MagicId } from '@obolo/shared';
import type { Step } from './script';

/**
 * M-R387 (client 2026-12-02; script P02–P05m): {bati} learns one magic on each planet. Right after the day's OBOLON
 * 「、、、{name}は、ついに、〇〇を、作れるようになる。」 (and the TOLD step after it):
 *   〔{bati}の体が、ぽうっと光る。スペルブックに、新しい魔法がひとつ増える〕 (a sparkle; the book's new medallion lights)
 *   OBOLON 「、、、{bati}が、『〇〇魔法』を、覚えた。」
 *   テロップ「{bati}が『〇〇魔法』を覚えた」
 * Day 3 (D04-S004, the Moon water bowl, before 「さっそく、コロリンを作ろう！」) adds OBOLON 「声を、、、歌う玉に、変える魔法だ。」.
 * M-R389: the スペルブック first appears on day 4 (D05-S007, SPELLBOOK_APPEARS) — so on day 3 and at day 4's own learning
 * (D05-S006, before the book is there) {bati} only glows; from day 5 the book opens and its new medallion lights.
 * The names, marks and days: @obolo/shared MAGICS.
 */
export function learnMagic(id: MagicId, what: string[] = []): Step[] {
  return [
    { t: 'se', sound: 'sparkle' },
    MAGIC[id].day <= SPELLBOOK_DAY ? { t: 'spellbook', learn: id, glow: true } : { t: 'spellbook', learn: id },
    { t: 'say', who: 'OBOLON', text: magicLearnedLine(id) },
    ...what.map((text): Step => ({ t: 'say', who: 'OBOLON', text })),
    { t: 'caption', text: magicLearnedCaption(id) },
  ];
}

/** day 3 (D04-S004): the ボイス魔法, and what it is */
export const LEARN_VOICE_MAGIC: Step[] = learnMagic('voice', [VOICE_MAGIC_WHAT]);

/** the story value set once the スペルブック has appeared (day 4, D05-S007): the Moon atelier's book button from then on */
export const SPELLBOOK_SHOWN = 'f_spellbook';

/** M-R389 (client 2026-12-02): the lines of the スペルブック's first appearance (D05-S007) */
export const SPELLBOOK_LINES = {
  want: 'このスペル、いいね！　とっておきたいな、、、',
  what: '、、、スペルブックだ。{bati}が覚えた魔法と、唱えたスペルは、、、ここに、残る。',
  three: 'もう、3つも覚えたんだ！',
  keep: 'いまのスペルは、スペルブックにしまっておくね。また使いたくなったら、「スペルブック出して」って言ってね！',
} as const;

/**
 * M-R389: day 4 (D05-S007), after the first art is made and in Bluena — the スペルブック appears for the first time:
 *   バティ「このスペル、いいね！　とっておきたいな、、、」
 *   〔{bati}の手のひらから、古い革表紙の分厚い本が、ふわりと現れる〕
 *   OBOLON「、、、スペルブックだ。{bati}が覚えた魔法と、唱えたスペルは、、、ここに、残る。」
 *   〔ページがめくれる：1ページ目『サーチ魔法』、2ページ目『ボイス魔法』（土星で作ったコロリンのスペルも、もう書かれている）〕
 *   〔3ページ目に『アート魔法』の文字が、金色に光りながら印字されていく〕
 *   バティ「もう、3つも覚えたんだ！」
 *   〔今のアートのスペルが、アート魔法のページに吸いこまれる〕
 *   バティ「いまのスペルは、スペルブックにしまっておくね。…」
 * The book stays open over the lines (StoryPlayer's book layer, SpellBookIntro) until 'close'.
 */
export const SPELLBOOK_APPEARS: Step[] = [
  { t: 'say', who: 'バティ', text: SPELLBOOK_LINES.want },
  { t: 'se', sound: 'magic' },
  { t: 'spellbook', intro: 'appear' },
  { t: 'say', who: 'OBOLON', text: SPELLBOOK_LINES.what },
  { t: 'spellbook', intro: 'pages' },
  { t: 'say', who: 'バティ', text: SPELLBOOK_LINES.three },
  { t: 'spellbook', intro: 'absorb' },
  { t: 'say', who: 'バティ', text: SPELLBOOK_LINES.keep },
  { t: 'spellbook', intro: 'close' },
  { t: 'set', key: SPELLBOOK_SHOWN, value: 'true' },
];
