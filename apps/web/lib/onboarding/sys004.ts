import { INVITE_GIFT_JPY, INVITE_GIFT_MANA, STARTER_GEM_MANA } from '@obolo/shared';
import type { Step } from './script';

/** the flag kept (story `sys.f_invite_intro_seen`) once SYS-S004 has played: from then on the invitation screen opens at once */
export const INVITE_INTRO_FLAG = 'f_invite_intro_seen';
/** the answer SYS004 leaves: 'write' (〔招待状を書く〕) or 'later' (〔あとで〕) */
export const INVITE_INTRO_ANSWER = 'invite_intro';

/**
 * SYS-S004 「招待状を、贈る」 (M-R355, client 2026-11-29; script P04/c03.md, ace0823a): shown once, the first time the
 * 〔招待〕 screen is opened on or after the day after the Eclipse (shared canInvite) — played by app/earth/InviteCard.
 * KIMORIN's jab, OBOLON's 「払うんじゃない…贈るんだ」, KIMORIN remembering his invitation came from his mother; then the
 * explanation and 〔招待状を書く／あとで〕.
 */
export const SYS004: Step[] = [
  { t: 'scene', id: 'SYS-S004' },
  { t: 'bgm', track: 'moon' },
  // 月の神殿。光の柱の中に、黒い球のOBOLON。となりで、KIMORINが、招待状の画面をのぞきこんでいる
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'notice', text: `招待状を贈る｜${INVITE_GIFT_JPY}円（または ${INVITE_GIFT_MANA}マナ）` },
  { t: 'say', who: 'KIMORIN', text: '……招待するのに、88円？' },
  { t: 'say', who: 'KIMORIN', text: 'なぜ、招待する側が、お金を払うんですか。バカバカしい。' },
  { t: 'say', who: 'KIMORIN', text: '誰が招待するんですか、そんな不合理なシステム。' },
  { t: 'say', who: 'OBOLON', text: '、、、それは、払うんじゃない。' },
  { t: 'say', who: 'OBOLON', text: '、、、贈るんだ。' },
  // 黒い球の上に、小さなマナジェムが一つ、ふわりと浮かぶ。中の光が、ゆっくり揺れている
  { t: 'se', sound: 'sparkle' },
  { t: 'say', who: 'OBOLON', text: '、、、その88は、、、招待された者の、最初のマナジェムになる。' },
  { t: 'say', who: 'OBOLON', text: '、、、{name}のマナジェムも、、、誰かが、贈ったものだ。' },
  // KIMORINが、ローブのポケットから、自分のマナジェムを取り出す。2日目に、ロケット場でMONBANから受け取った、あの石
  { t: 'still', image: 's/gh-gem-kimorin-c', fade: 0.3 },
  { t: 'se', sound: 'gem-hum' },
  { t: 'say', who: 'KIMORIN', text: '……私の、マナジェムも。' },
  { t: 'say', who: 'KIMORIN', text: '……母が、贈っていたのですね。' },
  // マナジェムの中の光が、ゆっくり揺れる。KIMORINの丸いサングラスに、その光が小さく映る
  { t: 'say', who: 'KIMORIN', text: '……母が、私に……。' },
  // しばらく、だれも、何も言わない
  { t: 'wait', s: 2 },
  { t: 'say', who: 'KIMORIN', text: '…………。' },
  { t: 'still', image: 's/moon-temple', fade: 0.3 },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '……88円で、恩を着せようとしても、無駄ですからね。' },
  // そう言いながら、KIMORINは、マナジェムを、そっとポケットに戻す。扇の尾が、ほんの少しだけ、ぱたりと揺れる
  { t: 'set', key: INVITE_INTRO_FLAG, value: '1' },
  {
    t: 'notice',
    text: `${INVITE_GIFT_JPY}円（または ${INVITE_GIFT_MANA}マナ）が、招待した人の最初のマナジェム（${STARTER_GEM_MANA}マナ）になります。招待状には、手紙（ひとこと）を書けます。手紙は、2日目に、マナジェムと一緒に届きます｜招待した人は、3日目に、あなたのダチになります`,
  },
  { t: 'choice', key: INVITE_INTRO_ANSWER, options: [{ label: '招待状を書く', goto: 'sys4-write' }, { label: 'あとで', goto: 'sys4-later' }] },
  { t: 'label', id: 'sys4-write' },
  { t: 'set', key: INVITE_INTRO_ANSWER, value: 'write' },
  { t: 'end' },
  { t: 'label', id: 'sys4-later' },
  { t: 'set', key: INVITE_INTRO_ANSWER, value: 'later' },
  { t: 'end' },
];
