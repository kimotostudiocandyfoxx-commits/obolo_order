// Chat stage: the lab's scripted partners (no backend). Fictional people; kinds are real animal / human models loaded read-only from lib/chat3d.
// Every scripted line carries the partner's sticker id (the 2D chat's `meta.slot`), so the partner avatar plays that sticker's 3D look while the text appears.
import type { AvatarSpec } from '@/lib/chat3d/avatar';
export type Person = { id: string; name: string; spec: AvatarSpec };
export const ME: Person = { id: 'me', name: 'あなた', spec: { kind: 'human', color: 'ruri', skin: 3, hair: { id: 'short', c: 2 } } };
export const PARTNERS: Person[] = [
  { id: 'mio', name: 'ミオ', spec: { kind: 'cat', color: 'sakura' } },
  { id: 'kai', name: 'カイ', spec: { kind: 'dog', color: 'wakaba' } },
  { id: 'yura', name: 'ユラ', spec: { kind: 'human', color: 'coral', skin: 6, hair: { id: 'bob', c: 0 } } },
];
/** `slot` = the sticker id (an emotion, a dance or a わざ), `style` = the style id (a test style only plays with ?styles=test; otherwise ふつう) */
export type Say = { text: string; slot?: string; style?: string };
export const FIRST_LINES: Record<string, Say> = { mio: { text: 'きょうは 月が きれいだね', slot: 'happy-talk' }, kai: { text: 'おつかれさま！ きょうは なにしてた？', slot: 'talk' }, yura: { text: 'やっほー。ひさしぶりだね', slot: 'happy-talk' } };
export const REPLIES: Say[] = [{ text: 'うん、そうなんだ！', slot: 'happy' }, { text: 'へえー、いいね。もっと きかせて', slot: 'surprised-talk' }, { text: 'ふふ、たのしそう', slot: 'laugh' }, { text: 'あとで いっしょに いこうよ', slot: 'banzai' }, { text: 'うーん、ちょっと かんがえるね', slot: 'thinking' }, { text: 'えっ、ほんとに？', slot: 'jump' }];
export const GROUP_SCRIPT: { who: string; text: string; slot?: string }[] = [
  { who: 'mio', text: 'みんな、きょうの 月 みた？', slot: 'talk' },
  { who: 'kai', text: 'みたみた！ まんまるだった', slot: 'happy-talk' },
  { who: 'yura', text: 'あとで おうた うたおうよ', slot: 'banzai' },
];
export const SONG_REPLY = { text: 'ありがとう！ わたしも うたうね', slot: 'happy-talk' };
/** the partner sings back with a sticker and a style of their own (the receiver's view of 'singing with stickers') */
export const SONG_REPLY_PERF = { sticker: 'spin-pose', style: 'muki' };
export const SONG_REPLY_LYRICS = 'つきの ひかりが ゆれている\nいっしょに うたおう ララララ';
export const MOCK_ITEMS = [
  { id: 'w1', title: 'つきの えほん', kind: 'art' as const, hue: 262 },
  { id: 'w2', title: 'ほしの うた', kind: 'song' as const, hue: 205 },
  { id: 'w3', title: 'ねこの ぬいぐるみ', kind: 'art' as const, hue: 20 },
];
/** what the lab's fake recogniser "hears" on each take (the real mic uses the browser's recogniser) */
export const MIC_TAKES = ['こんばんは、きょうの 月は まるいね', 'ねえ、きいて きいて！ すごいことが あったよ', 'うーん、どうしようかな'];
export type Msg = { id: number; who: string; kind: 'text' | 'song' | 'image' | 'video' | 'work'; text: string; sub?: string; slot?: string; style?: string; at: number; src?: string };
/** n older lines (for the history scroll test): alternating, short and long, a few stickers */
export function seedHistory(n: number, castIds: string[]): Msg[] {
  const parts = ['きのうは ありがとう', 'あのね、おもしろい ことが あったの。ひるまに ほしを みたら、ながれぼしが ふたつも とんだんだよ', 'そうなんだ', 'いいなあ！ わたしも みたかった', 'こんど いっしょに みよう', 'うん、やくそく', 'おやすみなさい', 'おはよう。よく ねむれた？', 'まだ ねむいよ', 'ふふ'];
  return Array.from({ length: n }, (_, i) => { const mine = i % 3 === 1; return { id: -n + i, who: mine ? 'me' : castIds[i % castIds.length], kind: 'text' as const, text: `${i + 1}. ${parts[i % parts.length]}`, slot: i % 5 === 0 ? 'happy' : undefined, at: Date.now() - (n - i) * 60000 }; });
}
