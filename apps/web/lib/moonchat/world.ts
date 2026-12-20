import { createMockChatWorld } from '@/lib/core/chat/chatMock';
import type { ChatApi } from '@/lib/core/chat/types';
import { moodOf, type ChatMood } from '@/lib/talk/chatFx';
import { FRIEND_IDS } from './faceBoxes';
import { metaOf, renderPlan } from './adapter';

/** the lab's dummy world: me + the 12 fictional test friends (each has a 2D chibi), through the same mock the Moon lab uses */
export const ME = 'me';
export const NAMES: Record<string, string> = { e01: 'ミオ', e02: 'カイ', e03: 'シン', e04: 'ナジ', e05: 'ハル', e07: 'ユラ', e09: 'ソラ', e10: 'リン', e11: 'モモ', e12: 'レン', d03: 'アヤ', d05: 'ココ' };

export type ChatWorld = { api: ChatApi; friendApi: (id: string) => ChatApi; nameOf: (id: string) => string; ids: string[] };

export function buildChatWorld(): ChatWorld {
  const world = createMockChatWorld();
  world.addUser(ME, 'あなた');
  for (const id of FRIEND_IDS) {
    world.addUser(id, NAMES[id] ?? id);
    world.makeFriends(ME, id);
  }
  return { api: world.as(ME), friendApi: (id) => world.as(id), nameOf: (id) => NAMES[id] ?? id, ids: FRIEND_IDS };
}

/** what a friend says first when the chat opens (one calm line, so the first thing seen is the quiet face) */
export const OPENING = 'きょうは月がきれいだね';

/** dummy answers by feeling: the friend answers the mood of what you typed with another mood, so the lab shows them all */
const ANSWERS: Record<ChatMood, string[]> = {
  joy: ['やったー！わたしもうれしい！', 'わーい、たのしくなってきた'],
  praise: ['えへへ、ありがとう', 'すごいでしょ、がんばったんだ'],
  celebrate: ['おめでとう！！やったね！！', 'ありがとう！！みんなでお祝いしよう！'],
  laugh: ['あはは、おもしろすぎる！', 'もう、笑いがとまらないよ'],
  surprise: ['えっ！？ほんとに！？', 'うそ！？ちょっとまって！？'],
  moved: ['ありがとう…うれしくて泣きそう', 'そんなこと言われたら、じんとくるよ'],
  magic: ['月の魔法、かけてみようか', 'ほら、星がきらきらしてる'],
  shock: ['ガーン…そんなぁ', 'ええっ、ショックだよ…'],
  angry: ['むむっ、ちょっとむかつく！', 'もう、ぷんぷんだよ'],
  awkward: ['えへへ、てれちゃうな', 'あはは…ちょっと気まずいね'],
  fail: ['ずこーっ！やらかしちゃった', 'しっぱいしちゃった…'],
  calm: ['うん、そうだね', 'おつかれさま、ゆっくりやすんでね', 'きょうね、月の魔法でお花がさいたの。ほんとにきれいだったから、あとでいっしょに見にいこうよ。ぜったい気に入ると思う！'],
};
let n = 0;
let lastAnswer = '';
export function replyTo(userText: string): string {
  const list = ANSWERS[moodOf(userText)];
  // the calm list's long line comes up now and then (the drama camera); the same line never comes twice in a row
  let a = list[(n++ + userText.length) % list.length];
  if (a === lastAnswer && list.length > 1) a = list[(n++ + userText.length) % list.length];
  lastAnswer = a;
  return a;
}

/** the meta a sender's phone attaches (the mood the rules found; a few bytes) */
export const metaFor = (text: string, speakerId: string) => metaOf(renderPlan({ text, speaker: { id: speakerId } }));

/** dummy pictures for the picture tray (existing art) */
export const PICS = ['/art/cover-moon.jpg', '/art/cover-sakura.jpg', '/art/cover-ocean.jpg', '/art/cover-forest.jpg', '/art/cover-candy.jpg', '/art/cover-dawn.jpg'];
