/**
 * {bati}'s quick lines (client 2026-12-07): short words recorded ONCE in {bati}'s fixed Fish voice, played the moment
 * {bati}'s reply shows, so a voice is heard at once while the reply's own voice is still being made; the reply's voice
 * follows right after (lib/voice/batiQuick.ts). Made by apps/web/scripts/bati-quick-voices.ts
 * (.github/workflows/bati-quick-voices.yml) into apps/web/public/bati/quick/<voice>/<id>.mp3 — changing a text here
 * makes that one line again.
 *
 * No imports here: the script reads this file by path, without an install.
 *
 * Intents: what the line fits.
 *  - ack: {bati} got it   - think: {bati} thinks   - happy: praise / joy   - answer: about to explain
 *  - go: setting off       - find: looking for something   - sorry: cannot / failed   - ask: asking back
 *  - greet: hello          - comfort: the member is down   - filler: a second quick line while the reply's voice is still coming
 */
export type QuickIntent = 'ack' | 'think' | 'happy' | 'answer' | 'go' | 'find' | 'sorry' | 'ask' | 'greet' | 'comfort' | 'filler';

export interface QuickLine {
  id: string;
  text: string;
  intent: QuickIntent;
}

export const BATI_QUICK_LINES: readonly QuickLine[] = [
  { id: 'ack-un', text: 'うん！', intent: 'ack' },
  { id: 'ack-ok', text: 'おっけー！', intent: 'ack' },
  { id: 'ack-makasete', text: 'まかせて〜！', intent: 'ack' },
  { id: 'ack-ryokai', text: 'りょうかい！', intent: 'ack' },
  { id: 'ack-iiyo', text: 'いいよ〜！', intent: 'ack' },
  { id: 'think-naruhodo', text: 'なるほど〜', intent: 'think' },
  { id: 'think-fumufumu', text: 'ふむふむ', intent: 'think' },
  { id: 'think-unun', text: 'うんうん', intent: 'think' },
  { id: 'happy-iine', text: 'それいいね！', intent: 'happy' },
  { id: 'happy-sugoi', text: 'すごーい！', intent: 'happy' },
  { id: 'happy-yatta', text: 'やったー！', intent: 'happy' },
  { id: 'happy-waa', text: 'わぁ、いいじゃん！', intent: 'happy' },
  { id: 'answer-anone', text: 'あのね', intent: 'answer' },
  { id: 'answer-sorewane', text: 'それはね', intent: 'answer' },
  { id: 'answer-jitsuwa', text: 'じつはね', intent: 'answer' },
  { id: 'go-ikuyo', text: 'いくよー！', intent: 'go' },
  { id: 'go-shuppatsu', text: 'しゅっぱーつ！', intent: 'go' },
  { id: 'find-sagasu', text: 'さがしてみるね！', intent: 'find' },
  { id: 'find-atsume', text: 'あつめてくるね！', intent: 'find' },
  { id: 'sorry-gomen', text: 'ごめんね〜', intent: 'sorry' },
  { id: 'sorry-muzui', text: 'うーん、むずかしいかも', intent: 'sorry' },
  { id: 'ask-docchi', text: 'どっちかな？', intent: 'ask' },
  { id: 'ask-dore', text: 'えっと、どれのこと？', intent: 'ask' },
  { id: 'greet-yahho', text: 'やっほー！', intent: 'greet' },
  { id: 'greet-okaeri', text: 'おかえり！', intent: 'greet' },
  { id: 'comfort-daijobu', text: 'だいじょうぶだよ', intent: 'comfort' },
  { id: 'comfort-sokka', text: 'そっかぁ…', intent: 'comfort' },
  { id: 'filler-ettone', text: 'えっとね…', intent: 'filler' },
  { id: 'filler-uunto', text: 'うーんとね', intent: 'filler' },
  { id: 'filler-matte', text: 'ちょっとまってね', intent: 'filler' },
];
