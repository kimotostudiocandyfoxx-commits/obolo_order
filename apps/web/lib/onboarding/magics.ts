import { magicLearnedCaption, magicLearnedLine, VOICE_MAGIC_WHAT, type MagicId } from '@obolo/shared';
import type { Step } from './script';

/**
 * M-R387 (client 2026-12-02; script P02–P05m): {bati} learns one magic on each planet. Right after the day's OBOLON
 * 「、、、{name}は、ついに、〇〇を、作れるようになる。」 (and the TOLD step after it):
 *   〔{bati}の体が、ぽうっと光る。スペルブックに、新しい魔法がひとつ増える〕 (a sparkle; the book's new page lights up)
 *   OBOLON 「、、、{bati}が、『〇〇魔法』を、覚えた。」
 *   テロップ「{bati}が『〇〇魔法』を覚えた」
 * Day 3 (D04-S004, the Moon water bowl, before 「さっそく、コロリンを作ろう！」) adds OBOLON 「声を、、、歌う玉に、変える魔法だ。」.
 * The names, marks and days: @obolo/shared MAGICS.
 */
export function learnMagic(id: MagicId, what: string[] = []): Step[] {
  return [
    { t: 'se', sound: 'sparkle' },
    { t: 'spellbook', learn: id },
    { t: 'say', who: 'OBOLON', text: magicLearnedLine(id) },
    ...what.map((text): Step => ({ t: 'say', who: 'OBOLON', text })),
    { t: 'caption', text: magicLearnedCaption(id) },
  ];
}

/** day 3 (D04-S004): the ボイス魔法, and what it is */
export const LEARN_VOICE_MAGIC: Step[] = learnMagic('voice', [VOICE_MAGIC_WHAT]);

/** day 2 (D03-S008), after the サーチ魔法 is told: {bati} gets the スペルブック (pages 1–2 lit, the rest 「？」) */
export const SPELLBOOK_GIVEN: Step[] = [{ t: 'se', sound: 'magic' }, { t: 'spellbook' }];
