import { CoreApiError } from '../client';
import type {
  ChatApi, ChatBand, ChatMember, ChatMessage, ChatPage, ChatReportBody, ChatRingFriend, ChatSendBody, ChatThread, ChatThreadSummary, ChatThreadType,
} from './types';

/**
 * Dummy-data chat with the same rules as the core (mutual ダチ only, blocks hide both sides, idempotent sends, read state, retention by time),
 * entirely in memory. The lab uses it to build the chat screens without a server; the shared contract
 * (packages/core-types/contract/chatApi.contract.ts) runs against this AND against the real core, so the two cannot drift apart.
 * No network, no storage, no timers.
 */
const DAY = 86_400_000;
const RETENTION: Record<ChatThreadType, number> = { dm: 400, group: 400, bati: 88 };
const err = (code: string, message: string, status = 400) => new CoreApiError(code, message, status, null);
const notFound = (what: string) => err('NOT_FOUND', what, 404);
const bandOf = (last: number | null, now: number): ChatBand => (last == null ? 'far' : now - last <= 7 * DAY ? 'near' : now - last <= 30 * DAY ? 'mid' : 'far');

interface MemberState { role: 'member' | 'admin'; joinedAt: number; left: boolean; lastReadSeq: number; muted: boolean; rev: number }
interface Thread { id: string; type: ChatThreadType; name: string | null; pairKey: string | null; createdAt: number; members: Map<string, MemberState>; messages: Msg[]; deleted: boolean }
interface Msg extends ChatMessage { _seq: number; _at: number; _key: string | null; _hash: string | null }

export interface MockChatWorld {
  addUser(id: string, name: string, o?: { under15?: boolean }): void;
  makeFriends(a: string, b: string, since?: number): void;
  /** the chat API as seen by one person */
  as(userId: string): ChatApi;
}

export function createMockChatWorld(o: { now?: () => number } = {}): MockChatWorld {
  const now = o.now ?? (() => Date.now());
  const users = new Map<string, { name: string; u15: boolean }>();
  const friends = new Map<string, number>(); // `${a}>${b}` -> since
  const blocks = new Set<string>(); // `${blocker}>${blocked}`
  const threads = new Map<string, Thread>();
  let seq = 0;
  let rev = 0;
  let n = 0;
  const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const isFriend = (a: string, b: string) => friends.has(`${a}>${b}`);
  const isBlocked = (a: string, b: string) => blocks.has(`${a}>${b}`) || blocks.has(`${b}>${a}`);
  const pairKey = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);

  function mayChat(me: string, other: string) {
    if (me === other || !users.has(other) || isBlocked(me, other)) throw notFound('Person not found');
    if (!isFriend(me, other) || !isFriend(other, me)) throw err('FRIENDS_ONLY', 'Chat is only between ダチ', 403);
  }
  function access(me: string, id: string): Thread {
    const t = threads.get(id);
    const m = t?.members.get(me);
    if (!t || t.deleted || !m || m.left) throw notFound('Chat not found');
    if (t.type === 'dm') {
      const other = [...t.members.keys()].find((x) => x !== me) as string;
      if (isBlocked(me, other)) throw notFound('Chat not found');
    }
    return t;
  }
  const visible = (t: Thread, me: string, m: Msg): boolean => {
    const st = t.members.get(me) as MemberState;
    return m._at > now() - RETENTION[t.type] * DAY && m._at >= st.joinedAt && !(m.senderId && isBlocked(me, m.senderId));
  };
  const unreadOf = (t: Thread, me: string): number => {
    const st = t.members.get(me) as MemberState;
    return t.messages.filter((m) => m._seq > st.lastReadSeq && m.kind !== 'system' && !m.deleted && m.senderId !== me && visible(t, me, m)).length;
  };
  const bump = (t: Thread, only?: string) => t.members.forEach((s, u) => { if (!only || only === u) s.rev = ++rev; });
  const memberOf = (t: Thread, id: string, s: MemberState): ChatMember => {
    const u = users.get(id);
    return { userId: id, displayName: u?.name ?? null, memberColor: null, headVersion: null, gone: !u, role: s.role };
  };
  function summary(t: Thread, me: string): ChatThreadSummary {
    const others = [...t.members].filter(([u, s]) => u !== me && !s.left).map(([u, s]) => memberOf(t, u, s));
    const last = [...t.messages].reverse().find((m) => m.kind !== 'system' && visible(t, me, m));
    const st = t.members.get(me) as MemberState;
    return {
      id: t.id, type: t.type, name: t.type === 'dm' ? (others[0]?.displayName ?? null) : t.name, members: others.slice(0, 5),
      memberCount: [...t.members.values()].filter((s) => !s.left).length,
      lastMessage: last ? { id: last.id, seq: last.seq, senderId: last.senderId, kind: last.kind, preview: last.deleted ? '' : (last.text ?? '').split('\n')[0].slice(0, 80), createdAt: last.createdAt, deleted: last.deleted } : null,
      sortAt: last ? last.createdAt : new Date(t.createdAt).toISOString(),
      unread: unreadOf(t, me), muted: st.muted, rev: String(st.rev),
    };
  }
  const full = (t: Thread, me: string): ChatThread => {
    const st = t.members.get(me) as MemberState;
    const lastRead = t.messages.find((m) => m._seq === st.lastReadSeq);
    return { ...summary(t, me), members: [...t.members].filter(([, s]) => !s.left).map(([u, s]) => memberOf(t, u, s)), lastReadSeq: st.lastReadSeq ? String(st.lastReadSeq) : null, lastReadMessageId: lastRead?.id ?? null, retentionDays: RETENTION[t.type] };
  };
  const inbox = (me: string) => [...threads.values()].filter((t) => {
    const m = t.members.get(me);
    if (!m || m.left || t.deleted) return false;
    if (t.type === 'dm' && isBlocked(me, [...t.members.keys()].find((x) => x !== me) as string)) return false;
    return true;
  });
  const sortedInbox = (me: string) => inbox(me).sort((a, b) => Date.parse(summary(b, me).sortAt) - Date.parse(summary(a, me).sortAt));
  const totalUnread = (me: string) => inbox(me).reduce((s, t) => s + unreadOf(t, me), 0);
  const maxRev = (me: string) => Math.max(0, ...[...threads.values()].map((t) => t.members.get(me)?.rev ?? 0));

  function create(me: string, type: ChatThreadType, name: string | null, people: string[], key: string | null): Thread {
    const t: Thread = { id: newId(), type, name, pairKey: key, createdAt: now(), members: new Map(), messages: [], deleted: false };
    for (const p of people) t.members.set(p, { role: p === me && type === 'group' ? 'admin' : 'member', joinedAt: now(), left: false, lastReadSeq: 0, muted: false, rev: ++rev });
    threads.set(t.id, t);
    return t;
  }
  const dmOf = (key: string) => [...threads.values()].find((t) => t.pairKey === key);

  function api(me: string): ChatApi {
    return {
      async ring(x = {}) {
        const off = Number(x.cursor ?? 0);
        const limit = x.limit ?? 12;
        const rows: ChatRingFriend[] = [...friends.entries()]
          .filter(([k]) => k.startsWith(`${me}>`))
          .map(([k, since]) => ({ id: k.split('>')[1], since }))
          .filter((f) => users.has(f.id) && !isBlocked(me, f.id) && isFriend(f.id, me))
          .map((f) => {
            const t = dmOf(pairKey(me, f.id));
            const last = t && !t.deleted ? [...t.messages].reverse().find((m) => m.kind !== 'system' && visible(t, me, m)) : undefined;
            return { userId: f.id, displayName: users.get(f.id)?.name ?? '', memberColor: null, headVersion: null, lastChatAt: last?.createdAt ?? null, band: bandOf(last ? last._at : null, now()), unread: t ? unreadOf(t, me) : 0, threadId: t?.id ?? null, dachiSince: new Date(f.since).toISOString() };
          })
          .sort((a, b) => (a.lastChatAt ? 0 : 1) - (b.lastChatAt ? 0 : 1) || (b.lastChatAt ?? '').localeCompare(a.lastChatAt ?? '') || b.dachiSince.localeCompare(a.dachiSince));
        return { items: rows.slice(off, off + limit), nextCursor: off + limit < rows.length ? String(off + limit) : null, unreadTotal: totalUnread(me) };
      },
      async threads(x = {}) {
        let list = sortedInbox(me).map((t) => summary(t, me));
        if (x.unread) list = list.filter((t) => t.unread > 0);
        if (x.type) list = list.filter((t) => t.type === x.type);
        if (x.q?.trim()) {
          const q = x.q.trim().toLowerCase();
          list = list.filter((t) => (t.name ?? '').toLowerCase().includes(q) || t.members.some((m) => (m.displayName ?? '').toLowerCase().includes(q)));
        }
        const off = Number(x.cursor ?? 0);
        const limit = x.limit ?? 30;
        return { items: list.slice(off, off + limit), nextCursor: off + limit < list.length ? String(off + limit) : null, unreadTotal: totalUnread(me), rev: String(maxRev(me)) };
      },
      async changes(since) {
        const s = Number(since);
        const items = sortedInbox(me).filter((t) => (t.members.get(me) as MemberState).rev > s).map((t) => summary(t, me));
        const removedIds = [...threads.values()].filter((t) => t.members.has(me) && (t.members.get(me) as MemberState).rev > s && !inbox(me).includes(t)).map((t) => t.id);
        return { rev: String(maxRev(me)), items, removedIds, unreadTotal: totalUnread(me) };
      },
      async openDm(friendId) {
        mayChat(me, friendId);
        return full(dmOf(pairKey(me, friendId)) ?? create(me, 'dm', null, [me, friendId], pairKey(me, friendId)), me);
      },
      async openBati(topic = 'main') {
        const key = `bati:${me}:${topic}`;
        return full(dmOf(key) ?? create(me, 'bati', null, [me], key), me);
      },
      async createGroup(name, memberIds) {
        const ids = [...new Set(memberIds)].filter((x) => x !== me);
        if (!name.trim() || name.length > 40 || ids.length < 1 || ids.length > 29) throw err('BAD_REQUEST', 'Bad group');
        for (const id of ids) mayChat(me, id);
        const all = [me, ...ids];
        for (const a of all) for (const b of all) if (a < b && (users.get(a)?.u15 || users.get(b)?.u15) && !(isFriend(a, b) && isFriend(b, a))) throw err('FRIENDS_ONLY', 'Chat is only between ダチ', 403);
        const t = create(me, 'group', name.trim(), all, null);
        return full(t, me);
      },
      async thread(id) { return full(access(me, id), me); },
      async renameGroup(id, name) {
        const t = access(me, id);
        if (t.type !== 'group') throw err('BAD_REQUEST', 'This is not a group');
        if ((t.members.get(me) as MemberState).role !== 'admin') throw err('FORBIDDEN', 'Only an admin can rename the group', 403);
        t.name = name.trim();
        bump(t);
        return full(t, me);
      },
      async messages(id, x = {}) {
        const t = access(me, id);
        const limit = Math.min(x.limit ?? 30, 88);
        let list = t.messages.filter((m) => visible(t, me, m));
        const forward = x.after != null && x.before == null;
        if (x.before != null) list = list.filter((m) => m._seq < Number(x.before));
        if (x.after != null) list = list.filter((m) => m._seq > Number(x.after));
        const page = forward ? list.slice(0, limit) : list.slice(-limit);
        const strip = (m: Msg): ChatMessage => { const { _seq, _at, _key, _hash, ...c } = m; return c; };
        const items = page.map(strip);
        return { items, nextBefore: !forward && list.length > limit && items.length ? items[0].seq : null, nextAfter: items.length ? items[items.length - 1].seq : null, hasMore: list.length > limit };
      },
      async pollMessages(id, x) {
        const t = access(me, id);
        const etag = `"t${(t.members.get(me) as MemberState).rev}-${x.after ?? ''}"`;
        if (x.etag === etag) return { page: null, etag };
        return { page: await this.messages(id, { after: x.after, limit: x.limit }), etag };
      },
      async send(id, body: ChatSendBody, key = newId()) {
        const t = access(me, id);
        if (t.type === 'dm') mayChat(me, [...t.members.keys()].find((x) => x !== me) as string);
        const hash = JSON.stringify(body);
        const dup = t.messages.find((m) => m._key === key && m.senderId === me);
        if (dup) {
          if (dup._hash !== hash) throw err('IDEMPOTENCY_CONFLICT', 'This Idempotency-Key was used for a different message', 409);
          const { _seq, _at, _key, _hash, ...c } = dup;
          return { message: c, replay: true };
        }
        if (body.kind === 'text' && (!body.text.trim() || [...body.text].length > 2000)) throw err('BAD_REQUEST', 'Bad text');
        const text = 'text' in body && body.text ? body.text.trim() : null;
        const m: Msg = {
          id: newId(), seq: String(++seq), threadId: t.id, senderId: me, kind: body.kind, text, media: null, seconds: body.kind === 'voice' ? body.seconds : null,
          workId: body.kind === 'work' ? body.workId : null, meta: body.meta ?? {}, createdAt: new Date(now()).toISOString(), deleted: false, _seq: seq, _at: now(), _key: key, _hash: hash,
        };
        t.messages.push(m);
        (t.members.get(me) as MemberState).lastReadSeq = m._seq;
        bump(t);
        const { _seq, _at, _key, _hash, ...c } = m;
        return { message: c, replay: false };
      },
      async deleteMessage(id, messageId) {
        const t = access(me, id);
        const m = t.messages.find((x) => x.id === messageId && x.senderId === me && !x.deleted);
        if (!m) throw notFound('Message not found');
        Object.assign(m, { deleted: true, text: null, media: null, workId: null, seconds: null, meta: {} });
        bump(t);
      },
      async markRead(id, upTo) {
        const t = access(me, id);
        const st = t.members.get(me) as MemberState;
        const top = [...t.messages].reverse().find((m) => upTo == null || m._seq <= Number(upTo));
        if (top && top._seq > st.lastReadSeq) st.lastReadSeq = top._seq;
        bump(t, me);
        return { unread: unreadOf(t, me), unreadTotal: totalUnread(me), rev: String(maxRev(me)) };
      },
      async mute(id, muted) { const t = access(me, id); (t.members.get(me) as MemberState).muted = muted; bump(t, me); },
      async addMembers(id, userIds) {
        const t = access(me, id);
        if (t.type !== 'group') throw err('BAD_REQUEST', 'This is not a group');
        for (const u of userIds) {
          mayChat(me, u);
          const cur = t.members.get(u);
          if (cur && !cur.left) continue;
          t.members.set(u, { role: 'member', joinedAt: now() + 1, left: false, lastReadSeq: seq, muted: false, rev: ++rev });
        }
        bump(t);
        return full(t, me);
      },
      async removeMember(id, userId) {
        const t = access(me, id);
        if (userId !== me && (t.type !== 'group' || (t.members.get(me) as MemberState).role !== 'admin')) throw err('FORBIDDEN', 'Only an admin can remove somebody', 403);
        const st = t.members.get(userId);
        if (!st || st.left) throw notFound('Member not found');
        st.left = true;
        st.rev = ++rev;
        const rest = [...t.members.values()].filter((s) => !s.left);
        if (!rest.length) t.deleted = true;
        else if (!rest.some((s) => s.role === 'admin')) rest[0].role = 'admin';
        bump(t);
      },
      async leave(id) {
        const t = access(me, id);
        if (t.type !== 'group') throw err('BAD_REQUEST', 'This is not a group');
        return this.removeMember(id, me);
      },
      async report(b: ChatReportBody) {
        if (!!b.messageId === !!b.userId) throw err('BAD_REQUEST', 'Name a message or a person');
        if (b.alsoBlock && b.userId) blocks.add(`${me}>${b.userId}`);
        return { id: newId(), blocked: !!b.alsoBlock };
      },
      async block(userId) { if (userId === me || !users.has(userId)) throw err('BAD_REQUEST', 'Bad person'); blocks.add(`${me}>${userId}`); threads.forEach((t) => bump(t)); },
      async unblock(userId) { blocks.delete(`${me}>${userId}`); threads.forEach((t) => bump(t)); },
      async blocks() { return { items: [...blocks].filter((b) => b.startsWith(`${me}>`)).map((b) => ({ userId: b.split('>')[1], displayName: users.get(b.split('>')[1])?.name ?? null, since: new Date(now()).toISOString() })) }; },
    };
  }

  return {
    addUser: (id, name, x = {}) => void users.set(id, { name, u15: !!x.under15 }),
    makeFriends: (a, b, since = now()) => { friends.set(`${a}>${b}`, since); friends.set(`${b}>${a}`, since); },
    as: api,
  };
}
