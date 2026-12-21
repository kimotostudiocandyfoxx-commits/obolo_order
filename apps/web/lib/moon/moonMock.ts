import { createMockChatWorld } from '@/lib/core/chat/chatMock';
import type { ChatApi } from '@/lib/core/chat/types';
import { isDemoFriend } from '@/lib/moon3d/demoFriends';
import { labChibi2dRecord, type Chibi2dRecord } from '@/lib/user/chibi2d';

/**
 * Dummy data for /lab/moon (?data=mock, the default): the chat mock world with 30 fictional ダチ, a group, a Bati chat, and the Bluena items.
 * Same rules as the core (chatMock.ts). Nothing here is wired to the core.
 */
export const ME = 'me';
const DAY = 86_400_000;

/** the test people who have a 2D chibi file (public/lab/chibi2d/<id>-t.webp); the others fall back to the 3D head's front frame */
const HAS_2D = new Set(['e01', 'e02', 'e03', 'e04', 'e05', 'e07', 'e09', 'e10', 'e11', 'e12', 'd03', 'd05']);
const HEADS = ['e01', 'e02', 'e03', 'e04', 'e05', 'e06', 'e07', 'e08', 'e09', 'e10', 'e11', 'e12', 'e13', 'd03', 'd05', 'w01', 'w02'];
/** user id -> the head files it uses (several dummy people share one head) */
export const headOf = (userId: string) => (/^f\d+$/.test(userId) ? HEADS[Number(userId.slice(1)) % HEADS.length] : userId);
export const chibiRecordOf = (userId: string): Chibi2dRecord => labChibi2dRecord(headOf(userId), HAS_2D.has(headOf(userId)));

const NAMES = ['ミオ', 'ソラ', 'ハル', 'ナギ', 'リン', 'カイ', 'ユズ', 'レン', 'アオイ', 'モモ', 'シオン', 'ツムギ', 'ヒナタ', 'ココ', 'ダイ', 'サク', 'ネネ', 'タケ', 'リコ', 'ユウ', 'メイ', 'トワ', 'イオ', 'マコ', 'ケイ', 'ノア', 'ハナ', 'ルカ', 'セナ', 'ミナト'];
/** [age of the last message in days (null = never chatted), days since becoming ダチ, unread] */
const PLAN: [number | null, number, number][] = [
  [0.02, 400, 3], [0.1, 380, 0], [0.5, 300, 1], [1, 250, 0], [2, 200, 12], [3, 190, 0], [5, 150, 0], [6.5, 140, 0],
  [9, 360, 0], [12, 330, 2], [16, 310, 0], [21, 280, 0], [28, 260, 0],
  [40, 500, 0], [60, 450, 0], [90, 420, 0], [150, 410, 0],
  ...Array.from({ length: 13 }, (_, i): [null, number, number] => [null, 3 + i * 9, 0]),
];
const LINES: [string, string][] = [
  ['今日の絵、見てくれた？', 'みたよ！すごくいい色'],
  ['ありがとう！うれしい', 'またあとで話そう'],
  ['新しい曲できたよ', 'えー、きいてみたい！'],
  ['あした遊べる？', 'いいよ、ひるすぎなら'],
  ['木星の木、育ってきた', 'わあ、かわいい！'],
  ['おつかれさま', 'おつかれ、ゆっくりやすんでね'],
];
export const DUMMY_PICS = [
  '/art/cover-moon.jpg', '/art/cover-sakura.jpg', '/art/cover-ocean.jpg', '/art/cover-forest.jpg', '/art/cover-candy.jpg', '/art/cover-dawn.jpg',
];
export type BluenaItem = { id: string; img: string };
/** the user's own items kept in Bluena (dummy; the first version shows only the user's own) */
export const BLUENA_ITEMS: BluenaItem[] = DUMMY_PICS.map((img, i) => ({ id: `b${i + 1}`, img })).concat([
  { id: 'b7', img: '/art/cover-space.jpg' }, { id: 'b8', img: '/art/cover-city.jpg' },
]);

export type MoonWorld = { api: ChatApi; friendApi: (id: string) => ChatApi; nameOf: (id: string) => string; ids: string[]; groupIds: string[] };

export function buildMoonWorld(nowMs = Date.now()): MoonWorld {
  let clock: number | null = null; // set only while seeding the past; live time otherwise
  const world = createMockChatWorld({ now: () => clock ?? Date.now() });
  world.addUser(ME, 'あなた');
  const ids: string[] = [];
  const nameById = new Map<string, string>([[ME, 'あなた']]);
  // only the demo friends exist (lib/moon3d/demoFriends.ts: people whose plaza head has no good 2D partner are left out); `at[k]` = the PLAN row of ids[k]
  const rows: number[] = [];
  PLAN.forEach(([age, since], i) => {
    const id = `f${i}`;
    if (!isDemoFriend(id)) return;
    rows.push(i);
    ids.push(id);
    nameById.set(id, NAMES[i % NAMES.length]);
    world.addUser(id, NAMES[i % NAMES.length]);
    world.makeFriends(ME, id, nowMs - since * DAY);
  });
  const me = world.as(ME);
  const at = async (t: number, f: () => Promise<unknown>) => { clock = t; await f(); clock = null; };
  // seeding is async in the mock but runs in one tick of promises; the caller awaits `ready`
  const seed = (async () => {
    for (let k = 0; k < rows.length; k++) {
      const i = rows[k];
      const [age, , unread] = PLAN[i];
      if (age == null) continue;
      const id = ids[k];
      const t0 = nowMs - age * DAY;
      clock = t0 - 120_000; // the thread is created before its first message (members only see messages from joining)
      const th = await me.openDm(id);
      clock = null;
      const them = world.as(id);
      const [a, b] = LINES[i % LINES.length];
      await at(t0 - 60_000, () => me.send(th.id, { kind: 'text', text: a }));
      await at(t0, () => them.send(th.id, { kind: 'text', text: b }));
      if (unread > 0) {
        for (let k = 1; k < unread; k++) await at(t0 + k * 1000, () => them.send(th.id, { kind: 'text', text: ['ねえねえ', 'きいてる？', 'あとでおしえてね！'][k % 3] }));
        if (k === 0) await at(t0 + 4000, () => them.send(th.id, { kind: 'image', mediaId: 'local', meta: { img: DUMMY_PICS[1] }, text: 'これ、かいてみた' }));
      } else await me.markRead(th.id);
    }
    // a group of three and the Bati chat
    clock = nowMs - 30 * DAY;
    const g = await me.createGroup('おえかきなかま', [ids[1], ids[3], ids[5]]);
    clock = null;
    await at(nowMs - 3 * 3600_000, () => world.as(ids[3]).send(g.id, { kind: 'text', text: 'みんな、今夜あつまれる？' }));
    await at(nowMs - 2 * 3600_000, () => world.as(ids[5]).send(g.id, { kind: 'text', text: 'いくよー！' }));
    clock = nowMs - 30 * DAY;
    const g2 = await me.createGroup('うたのへや', [ids[8], ids[10]]);
    clock = null;
    await at(nowMs - 9 * DAY, () => world.as(ids[8]).send(g2.id, { kind: 'text', text: 'さいごの音、もういちど' }));
    await me.markRead(g2.id);
    clock = nowMs - 30 * DAY;
    const bt = await me.openBati();
    clock = null;
    await at(nowMs - 4 * 3600_000, () => me.send(bt.id, { kind: 'text', text: 'きょうは何をつくろうかな' }));
    await me.markRead(bt.id);
  })();
  // every call waits for the seed
  const wrap = (a: ChatApi): ChatApi =>
    new Proxy(a, { get: (t, k) => (typeof (t as never)[k] === 'function' ? async (...x: unknown[]) => { await seed; return ((t as never)[k] as (...y: unknown[]) => unknown).apply(t, x); } : (t as never)[k]) });
  return { api: wrap(me), friendApi: (id) => wrap(world.as(id)), nameOf: (id) => nameById.get(id) ?? '', ids, groupIds: [] };
}

/** what a friend answers (dummy) */
export const CANNED = ['うん、いいね！', 'あはは、そうなんだ', 'えっ、ほんとに？', 'ありがとう、うれしい！', 'あとでゆっくり見るね', 'おつかれさま'];
