/**
 * Client 2026-11-30: {bati} shows a picture in the chat ONLY when the member asks for one or wants to see something —
 * 「〜を見せて」「〜の写真ある？」「〜の絵」「〜ってどんな見た目？」「どんな形／色／姿？」「見てみたい」 … A question
 * about facts (「パンダってどんな動物？」「ブラックホールって何？」「どこにあるの？」), a worry, a feeling or a health
 * question gets words only. The first talk with a newborn {bati} (day 2) shows no picture at all (`pictures: false`).
 *
 * One rule for the server (whether {bati} may draw: apps/api buddy.service.ts) and the app (whether a library picture
 * is looked for beside the answer: AtelierChat, the demo).
 */

// a worry, a feeling, the body: never a picture beside it
const NOT_FOR_PICTURES = /痛|かゆ|熱が|せき|咳|病気|びょうき|つらい|辛い|眠れ|ねむれ|悩|なや|いじめ|こわい|怖|死|けが|怪我|さみしい|寂しい|かなしい|悲しい/;
// asking to see: 見せて / 見たい / 見てみたい / 見れる / 見える？, a picture / photo / image / illustration, how it looks
const WANTS_TO_SEE = new RegExp(
  [
    '見せ|みせて|みせる|見たい|見てみた|みてみた|見れる|見られる|見える[?？]|みえる[?？]',
    '写真|しゃしん|画像|がぞう|絵(?!本|文字)|イラスト|ピクチャ|図(?:で|を|が|に|は|って)|描い|描け|描く',
    '見た目|みため|どんな(?:姿|すがた|形|かたち|色|いろ|顔|かお|感じに見え|ふうに見え)|姿|すがた|どう見え|どうみえ',
    '\\b(?:show me|picture|photo|image|look like|looks like|what does .+ look)\\b',
  ].join('|'),
  'i',
);

/** does the member's message ask to see a picture (see the top of this file)? */
export function asksForPicture(text: string): boolean {
  const t = text.trim();
  if (!t || NOT_FOR_PICTURES.test(t)) return false;
  return WANTS_TO_SEE.test(t);
}
