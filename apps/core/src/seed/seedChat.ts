import { sql } from 'drizzle-orm';
import type { Db } from '../db/db';
import { messages, threadMembers, threads } from '../db/schema-chat';
import { recomputeUnread } from '../chat/service';
import { pairKeyOf, rows, uid } from '../chat/sql';
import { seedId } from './seed';

/**
 * A few test chats for the core-test environment (MC). FICTIONAL people only (the seed users of seed.ts, which must already exist: call
 * seedTest first); every row has test = true; no emoji, no "AI" word. Deterministic ids; running it again rebuilds these chats with fresh
 * times (so "3 days ago" stays 3 days ago) and never duplicates a row. The viewer (テスト・ミツキ) has: a recent 1-1 with ミオ with unread
 * lines, a 20-day-old 1-1 with ソラ (mid ring), a group, and a Bati chat whose last line is unread.
 */
type Who = 'viewer' | 'mio' | 'sola' | 'haru' | 'bati';
interface Line { from: Who; text: string; minutesAgo: number; kind?: 'image'; meta?: Record<string, unknown> }
interface ChatSpec {
  key: string;
  type: 'dm' | 'group' | 'bati';
  name?: string;
  members: Exclude<Who, 'bati'>[];
  createdBy: Exclude<Who, 'bati'>;
  /** how many lines (from the start) the viewer has read */
  viewerRead: number;
  lines: Line[];
}
const D = 1440;
export const SEED_CHATS: ChatSpec[] = [
  {
    key: 'viewer-mio', type: 'dm', members: ['viewer', 'mio'], createdBy: 'viewer', viewerRead: 4,
    lines: [
      { from: 'mio', text: 'おはよう、昨日の絵見たよ', minutesAgo: 3 * D },
      { from: 'viewer', text: 'ありがとう。ねこのひるねのやつ？', minutesAgo: 3 * D - 20 },
      { from: 'mio', text: 'そうそう。色がやさしくてすき', minutesAgo: 3 * D - 25 },
      { from: 'viewer', text: 'うれしい。今度は海を描いてみる', minutesAgo: 3 * D - 40 },
      { from: 'mio', text: '楽しみにしてる', minutesAgo: 2 * D },
      { from: 'mio', text: 'これ、下書きの写真', minutesAgo: 2 * D - 5, kind: 'image', meta: { expression: 'smile', mouth: { open: 0.2 } } },
      { from: 'mio', text: '見てくれた？', minutesAgo: 90 },
    ],
  },
  {
    key: 'viewer-sola', type: 'dm', members: ['viewer', 'sola'], createdBy: 'sola', viewerRead: 3,
    lines: [
      { from: 'sola', text: 'ドット絵のロボ、できたよ', minutesAgo: 21 * D },
      { from: 'viewer', text: 'かっこいい！動かしてみたい', minutesAgo: 20 * D + 600 },
      { from: 'sola', text: 'こんど広場でみせるね', minutesAgo: 20 * D },
    ],
  },
  {
    key: 'mio-haru', type: 'dm', members: ['mio', 'haru'], createdBy: 'mio', viewerRead: 0,
    lines: [
      { from: 'haru', text: 'カフェの曲、教えて', minutesAgo: 2 * D + 30 },
      { from: 'mio', text: 'あとで送るね', minutesAgo: 2 * D },
    ],
  },
  {
    key: 'group-neko', type: 'group', name: 'ねこ好き集まれ', members: ['viewer', 'mio', 'sola'], createdBy: 'viewer', viewerRead: 2,
    lines: [
      { from: 'viewer', text: 'ねこの絵、みんなで描かない？', minutesAgo: 6 * D },
      { from: 'sola', text: 'いいね、ぼくはロボねこ', minutesAgo: 6 * D - 30 },
      { from: 'mio', text: '水彩でいく', minutesAgo: 5 * D },
      { from: 'sola', text: 'かたちはどうする？', minutesAgo: 5 * D - 10 },
    ],
  },
  {
    key: 'viewer-bati', type: 'bati', members: ['viewer'], createdBy: 'viewer', viewerRead: 2,
    lines: [
      { from: 'viewer', text: '海のぼうけんの絵をつくりたい', minutesAgo: 30 },
      { from: 'bati', text: 'いいですね。どんな色の海にしますか', minutesAgo: 29 },
      { from: 'viewer', text: 'あさやけの海', minutesAgo: 20 },
      { from: 'bati', text: '下書きを作りました。見てみますか', minutesAgo: 18 },
    ],
  },
];

export async function seedChatTest(db: Db, o: { now?: Date } = {}): Promise<{ threads: number; messages: number }> {
  const now = o.now ?? new Date();
  const uidOf = (w: Exclude<Who, 'bati'>) => seedId(`user:${w}`);
  let nThreads = 0;
  let nMessages = 0;
  for (const c of SEED_CHATS) {
    const tid = seedId(`chat:${c.key}`);
    const people = c.members.map(uidOf);
    // a clean rebuild of this one chat
    await db.execute(sql`UPDATE reports SET message_id = NULL, thread_id = NULL WHERE thread_id = ${uid(tid)}`);
    await db.execute(sql`DELETE FROM messages WHERE thread_id = ${uid(tid)}`);
    await db.execute(sql`DELETE FROM thread_members WHERE thread_id = ${uid(tid)}`);
    await db.execute(sql`DELETE FROM threads WHERE id = ${uid(tid)}`);
    const first = new Date(now.getTime() - Math.max(...c.lines.map((l) => l.minutesAgo)) * 60_000 - 60_000);
    await db.insert(threads).values({
      id: tid, type: c.type, name: c.name ?? null,
      pairKey: c.type === 'dm' ? pairKeyOf(people[0], people[1]) : null,
      batiUserId: c.type === 'bati' ? uidOf('viewer') : null, batiTopic: c.type === 'bati' ? 'main' : null,
      createdBy: uidOf(c.createdBy), test: true, createdAt: first,
    });
    await db.insert(threadMembers).values(people.map((p) => ({ threadId: tid, userId: p, role: p === uidOf(c.createdBy) && c.type === 'group' ? 'admin' : 'member', joinedAt: first, test: true })));
    const seqs: number[] = [];
    let lastId = '';
    let lastAt = first;
    for (const [i, l] of c.lines.entries()) {
      const at = new Date(now.getTime() - l.minutesAgo * 60_000);
      const id = seedId(`chat:${c.key}:${i}`);
      let mediaId: string | null = null;
      if (l.kind === 'image' && l.from !== 'bati') {
        // a picture of the sender's own seeded work (stored once in media; the chat only points at it)
        const m = await rows<{ id: string }>(db, sql`SELECT id FROM media WHERE owner_id = ${uid(uidOf(l.from))} AND kind = 'image' AND state = 'ready' ORDER BY id LIMIT 1`);
        mediaId = m[0]?.id ?? null;
      }
      const kind = mediaId ? 'image' : 'text';
      const [row] = await db.insert(messages).values({
        id, threadId: tid, senderId: l.from === 'bati' ? null : uidOf(l.from), kind, text: l.text, mediaId, meta: mediaId ? (l.meta ?? {}) : {}, test: true, createdAt: at,
      }).returning({ seq: messages.seq });
      seqs.push(row.seq);
      if (at >= lastAt) { lastAt = at; lastId = id; }
      nMessages++;
    }
    await db.update(threads).set({ lastMessageId: lastId, lastMessageAt: lastAt }).where(sql`${threads.id} = ${tid}::uuid`);
    // read marks: everybody but the viewer has read everything; the viewer has read the first `viewerRead` lines
    for (const p of people) {
      const readUpTo = p === uidOf('viewer') ? c.viewerRead : c.lines.length;
      const seq = readUpTo > 0 ? seqs[readUpTo - 1] : 0;
      const mid = readUpTo > 0 ? seedId(`chat:${c.key}:${readUpTo - 1}`) : null;
      await db.execute(sql`UPDATE thread_members SET last_read_seq = ${seq}, last_read_message_id = ${mid}::uuid WHERE thread_id = ${uid(tid)} AND user_id = ${uid(p)}`);
    }
    await recomputeUnread(db, tid, now);
    nThreads++;
  }
  return { threads: nThreads, messages: nMessages };
}
