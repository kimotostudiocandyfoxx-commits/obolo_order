// Chat stage: the lab's scripted partners (no backend). Fictional people; kinds are real animal / human models loaded read-only from lib/chat3d.
import type { AvatarSpec } from '@/lib/chat3d/avatar';
export type Person = { id: string; name: string; spec: AvatarSpec };
export const ME: Person = { id: 'me', name: 'あなた', spec: { kind: 'human', color: 'ruri', skin: 3, hair: { id: 'short', c: 2 } } };
export const PARTNERS: Person[] = [
  { id: 'mio', name: 'ミオ', spec: { kind: 'cat', color: 'sakura' } },
  { id: 'kai', name: 'カイ', spec: { kind: 'dog', color: 'wakaba' } },
  { id: 'yura', name: 'ユラ', spec: { kind: 'human', color: 'coral', skin: 6, hair: { id: 'bob', c: 0 } } },
];
export const FIRST_LINES: Record<string, string> = { mio: 'きょうは 月が きれいだね', kai: 'おつかれさま！ きょうは なにしてた？', yura: 'やっほー。ひさしぶりだね' };
export const REPLIES = ['うん、そうなんだ！', 'へえー、いいね。もっと きかせて', 'ふふ、たのしそう', 'あとで いっしょに いこうよ'];
export const GROUP_SCRIPT: { who: string; text: string }[] = [
  { who: 'mio', text: 'みんな、きょうの 月 みた？' },
  { who: 'kai', text: 'みたみた！ まんまるだった' },
  { who: 'yura', text: 'あとで おうた うたおうよ' },
];
export const SONG_REPLY = 'ありがとう！ わたしも うたうね';
export const SONG_REPLY_LYRICS = 'つきの ひかりが ゆれている\nいっしょに うたおう ララララ';
export const MOCK_ITEMS = [
  { id: 'w1', title: 'つきの えほん', kind: 'art' as const, hue: 262 },
  { id: 'w2', title: 'ほしの うた', kind: 'song' as const, hue: 205 },
  { id: 'w3', title: 'ねこの ぬいぐるみ', kind: 'art' as const, hue: 20 },
];
export type LogEntry = { id: number; who: string; kind: 'text' | 'song' | 'image' | 'video' | 'work'; text: string; sub?: string; at: number };
