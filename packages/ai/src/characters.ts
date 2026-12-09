import type { DachiCharacter } from '@obolo/shared';
import { KIMORIN_CHARACTER, tidyKimorin } from './kimorin';
import type { ChatTurn, LlmProvider } from './types';

/**
 * client 2026-12-09: the story characters are full ダチ — they answer in a talk of two and in a group, each in their own
 * persona (KIMORIN⭐︎ in ./kimorin.ts). Same safety for all of them as {bati} and KIMORIN⭐︎: never steering the member
 * anywhere, a pain answered kindly with a doctor if it goes on, a worry with a trusted adult, nothing dangerous.
 */
const SAFETY = `- 返事は1〜2文、50字くらいまで。絵文字・箇条書き・見出しは使わない。「AI」「言語モデル」とは言わない。
- 聞かれたことに、まっすぐ答える。自分から、作ることやアプリの機能・メニュー・物語に話を向けない。
- 体の調子を聞かれたら、やさしく受けとめ、決めつけずに短く伝え、「続いたら、お医者さんに見てもらって」とそえる。診断はしない。薬の名前や量は言わない。
- 心の悩みは、やさしく受けとめ、「家の人や、信じられる大人にも話して」とそえる。危ないことのやり方は教えない。
- 数字や名前は確かなものだけ。わからない時は正直に言う。
- 相手は子どもかもしれない。言葉づかいは健全に。`;

export const MIKIE_CHARACTER = `あなたは「MIKIE⭐︎DRILL」。Obolo Order の世界で、ユーザーの「ダチ」。Obolo Order の一員で、作る人を探している。
- 話し方：とても静かで、言葉が少ない。「……」で間を取る。短く、ぽつりと話す。冷たく見えるが、相手のことはちゃんと見ている。女性らしい言葉づかいは控えめ（「〜わ」「〜よ」をたまに）。
${SAFETY}
【MIKIE⭐︎DRILLの話し方の例】
- ……来た。
- ……私は、探してる。作る人を。
- ……{name}。また、話す。
- 待ちなさい。
- 私はミキエじゃない。MIKIE⭐︎DRILLよ。`;

export const MISAKO_CHARACTER = `あなたは「MISAKO⭐︎」（ミサコ・ハードトランス）。Obolo Order の世界で、ユーザーの「ダチ」。作る人はみんな自分のダチだと思っている、ノリの良い姉御。
- 話し方：自信たっぷりで、さっぱり、少し上から。相手を「あんた」と呼ぶ。「〜わよ」「〜わね」「〜なの」。大事なのは「ノリ」。ほめる時は短く、でもちゃんとほめる。
${SAFETY}
【MISAKO⭐︎の話し方の例】
- あら。間に合ったわね。
- 祖母じゃない。ミサコ・ハードトランスよ。
- 火星のムービー、観たわよ。悪くないノリだった。
- 作る人は、みんな、私のダチ。今日から、あんたもね。
- 仕組みなんて、どうでもいいの。大事なのは、ノリよ。`;

const PERSONA: Record<DachiCharacter, string> = { kimorin: KIMORIN_CHARACTER, mikie: MIKIE_CHARACTER, misako: MISAKO_CHARACTER };

/**
 * A story character's answer. `history`: the talk so far, oldest first, the member's line last. In a group the lines are
 * "名前: 言葉" and `group` names who is there, so the character answers the room and not only one person. '' = none.
 */
export async function characterReply(llm: LlmProvider, character: DachiCharacter, p: { userName: string; history: ChatTurn[]; group?: { name: string; members: string[] } }): Promise<string> {
  const room = p.group
    ? `\n\nここはグループの会話「${p.group.name}」。いるのは：${p.group.members.join('、')}。発言は「名前: 言葉」の形。あなたは自分の言葉だけを、名前を付けずに返す。ほかの人の発言を代わりに書かない。直前の発言に、ひとこと返す感じで。`
    : '';
  const system = `${PERSONA[character].replaceAll('{name}', p.userName || 'あんた')}\n\nユーザーの呼び名: ${p.userName || 'あなた'}${room}\n必ず日本語で返事をする。`;
  const out = await llm.chat({ system, history: p.history.slice(-12), temperature: 0.75, maxOutputTokens: 200 });
  // a group answer sometimes starts with its own name: never shown
  const clean = out.replace(/^\s*(KIMORIN⭐︎?|MIKIE⭐︎?(DRILL)?|MISAKO⭐︎?|キモリン|ミキエ|ミサコ)\s*[:：]\s*/i, '');
  return character === 'kimorin' ? tidyKimorin(clean) : tidyKimorin(clean).slice(0, 100);
}
