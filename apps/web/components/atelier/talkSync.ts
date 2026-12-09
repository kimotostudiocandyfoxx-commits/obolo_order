import type { Api, BatiTalkMessage, RoomBookmark, RoomBookmarkSave } from '@/lib/api';
import { KIND_NOUN } from './intent';
import { roomName, type Room } from './rooms';
import { replaceTalks, setTalksListener, talks, type Talk } from './shelf';
import type { Msg, Work } from './work';

/**
 * Client 2026-12-09: {bati}'s talks follow the account. Every talk (the lobby's and each magic room's) is saved on the
 * server for 88 days, message by message with the device's own ids (a save is idempotent: the same id replaces its body),
 * and each magic room also keeps a BOOKMARK (title, work, spell, a short rule-made summary, done / seen / told) that stays
 * after the talk's text is gone, so a room can always be continued (docs/privacy/room-bookmarks.md).
 *
 * Offline-tolerant without a queue of its own: what was sent is remembered by a small hash per message (SYNC_KEY); a save
 * that fails just stays "not sent" and goes with the next sync. Pulling merges by id: the device's order and words win,
 * a message only the server has is put in by its place, and a work card that finished elsewhere takes its finished copy.
 */

const SYNC_KEY = 'obolo.atelier.sync.v1';
type SyncState = { sent: Record<string, Record<string, string>>; rooms: Record<string, string> };

function readState(): SyncState {
  try {
    const s = JSON.parse(localStorage.getItem(SYNC_KEY) ?? 'null') as SyncState | null;
    return s && s.sent && s.rooms ? s : { sent: {}, rooms: {} };
  } catch {
    return { sent: {}, rooms: {} };
  }
}
function writeState(s: SyncState) {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(s));
  } catch {
    /* full / private: sent again next time (the server keeps one copy per id) */
  }
}

/** a small stable hash (the "sent" mark of a message / a bookmark) */
export function hashOf(v: unknown): string {
  const s = JSON.stringify(v) ?? '';
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length.toString(36)}.${(h >>> 0).toString(36)}`;
}

const WORK_KEEP = ['id', 'kind', 'status', 'title', 'image', 'poster', 'audio', 'video', 'job', 'ref', 'createdAt'] as const;
/** a message cut to what is worth keeping: no data:/blob: (a file or picture is a link), a work is its identity */
export function slimMsg(m: Msg): Record<string, unknown> | null {
  const scrub = (v: unknown, depth = 0): unknown => {
    if (depth > 6) return undefined;
    if (typeof v === 'string') return v.startsWith('data:') || v.startsWith('blob:') ? undefined : v.length > 2000 ? v.slice(0, 2000) : v;
    if (Array.isArray(v)) return v.slice(0, 40).map((x) => scrub(x, depth + 1)).filter((x) => x !== undefined);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) {
        const w = scrub(x, depth + 1);
        if (w !== undefined) o[k] = w;
      }
      return o;
    }
    return v;
  };
  if (m.who === 'work') {
    const w = m.work as unknown as Record<string, unknown>;
    // a card still being made with no job to follow is a moment of this page only
    if (m.work.status === 'making' && !m.work.job) return null;
    return { id: m.id, who: 'work', work: scrub(Object.fromEntries(WORK_KEEP.filter((k) => w[k] !== undefined).map((k) => [k, w[k]]))) };
  }
  return scrub(m) as Record<string, unknown>;
}

/** the messages of a talk not yet sent as they are now */
export function pendingOf(t: Talk, sent: Record<string, string> = {}): BatiTalkMessage[] {
  const out: BatiTalkMessage[] = [];
  t.msgs.forEach((m, pos) => {
    const msg = slimMsg(m);
    if (!msg) return;
    if (sent[m.id] === hashOf(msg)) return;
    out.push({ id: m.id, pos, msg });
  });
  return out;
}

/** a work finished elsewhere beats a card still making here */
const riper = (a: Work, b: Work) => (a.status !== 'ready' && b.status === 'ready' ? b : a);

/** the device's messages and the server's, by id (the device's order and words win; the server's only ones by place) */
export function mergeMsgs(local: Msg[], remote: BatiTalkMessage[]): Msg[] {
  const byId = new Map(remote.map((r) => [r.id, r]));
  const out: Msg[] = local.map((m) => {
    const r = byId.get(m.id);
    if (r && m.who === 'work' && (r.msg as { who?: string }).who === 'work') {
      const w = riper(m.work, (r.msg as { work: Work }).work);
      return w === m.work ? m : { ...m, work: { ...m.work, ...w } };
    }
    return m;
  });
  const have = new Set(local.map((m) => m.id));
  const extra = remote.filter((r) => !have.has(r.id)).sort((a, b) => a.pos - b.pos);
  for (const r of extra) {
    const msg = { ...(r.msg as object), id: r.id } as Msg;
    out.splice(Math.min(r.pos, out.length), 0, msg);
  }
  return out;
}

/** the room's current spell (the talismans' labels of its newest spell) */
export function roomSpell(t: Talk): string[] {
  for (let i = t.msgs.length - 1; i >= 0; i--) {
    const m = t.msgs[i];
    if (m.who === 'bati' && m.plan?.tags?.length) return m.plan.tags.map((x) => x.ja).filter(Boolean).slice(0, 24);
  }
  return t.room?.spell ?? [];
}

/** a short summary made by rule (no model call): the room, its spell, the member's last asks, its works */
export function roomSummary(t: Talk): string {
  if (!t.room) return '';
  const parts: string[] = [`${roomName(t.room)}。`];
  const spell = roomSpell(t);
  if (spell.length) parts.push(`スペル：${spell.join('・')}。`);
  const asks = t.msgs.filter((m): m is Extract<Msg, { who: 'me' }> => m.who === 'me' && !!m.text?.trim()).slice(-4).map((m) => `「${m.text.trim().replace(/\s+/g, ' ').slice(0, 60)}」`);
  if (asks.length) parts.push(`きみのお願い：${asks.join('／')}。`);
  const works = t.msgs.filter((m): m is Extract<Msg, { who: 'work' }> => m.who === 'work' && m.work.status === 'ready').slice(-3).map((m) => m.work.title || KIND_NOUN[m.work.kind] || '作品');
  if (works.length) parts.push(`できた作品：${works.join('・')}。`);
  else if (t.room.summary && !asks.length) return t.room.summary;
  return parts.join('').slice(0, 600);
}

export function bookmarkOf(t: Talk): RoomBookmarkSave | null {
  if (!t.room) return null;
  const r = t.room;
  return {
    kind: r.kind,
    title: r.title ?? null,
    workId: r.workId ?? null,
    thumb: r.thumb && (r.thumb.startsWith('/') || r.thumb.startsWith('https://')) ? r.thumb : null,
    spell: roomSpell(t),
    summary: roomSummary(t) || null,
    status: r.doneAt ? 'done' : 'making',
    doneAt: r.doneAt ?? null,
    seenAt: r.seenAt ?? null,
    toldAt: r.toldAt ?? null,
    createdAt: t.at,
  };
}

const later = (a?: string | null, b?: string | null) => (!a ? (b ?? undefined) : !b ? a : a > b ? a : b);
/** a room's marks after the server's copy (marks only move forward) */
export function mergeRoom(local: Room | undefined, b: RoomBookmark): Room {
  return {
    ...local,
    kind: (local?.kind ?? b.kind) as Room['kind'],
    ...(local?.title || b.title ? { title: local?.title ?? b.title ?? undefined } : {}),
    ...(local?.workId || b.workId ? { workId: local?.workId ?? b.workId ?? undefined } : {}),
    ...(local?.thumb || b.thumb ? { thumb: local?.thumb ?? b.thumb ?? undefined } : {}),
    doneAt: later(local?.doneAt, b.doneAt),
    seenAt: later(local?.seenAt, b.seenAt),
    toldAt: later(local?.toldAt, b.toldAt),
    ...(b.summary ? { summary: b.summary } : {}),
    ...(b.spell?.length ? { spell: b.spell } : {}),
  };
}

let api: Api | null = null;
let busy: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** sends what is not sent yet (talk messages, room bookmarks); failures wait for the next time */
export async function flush(a: Api, all: Talk[] = talks()): Promise<void> {
  const st = readState();
  for (const t of all) {
    const pend = pendingOf(t, st.sent[t.id]);
    for (let i = 0; i < pend.length; i += 50) {
      const page = pend.slice(i, i + 50);
      try {
        await a.pushBatiTalk(t.id, { talkAt: t.at, msgs: page });
        st.sent[t.id] = { ...st.sent[t.id], ...Object.fromEntries(page.map((p) => [p.id, hashOf(p.msg)])) };
        writeState(st);
      } catch {
        return;
      }
    }
    const b = bookmarkOf(t);
    if (b && st.rooms[t.id] !== hashOf(b)) {
      try {
        await a.saveRoomBookmark(t.id, b);
        st.rooms[t.id] = hashOf(b);
        writeState(st);
      } catch {
        return;
      }
    }
  }
}

/** takes the server's talks (88 days) and rooms into this device's copy */
export async function pull(a: Api): Promise<boolean> {
  let changed = false;
  const [remoteTalks, rooms] = await Promise.all([a.batiTalks().catch(() => null), a.roomBookmarks().catch(() => null)]);
  let all = talks();
  const st = readState();
  if (remoteTalks) {
    for (const rt of remoteTalks.slice(0, 30)) {
      const local = all.find((t) => t.id === rt.talkId);
      const sentCount = Object.keys(st.sent[rt.talkId] ?? {}).length;
      if (local && rt.count <= Math.max(sentCount, local.msgs.length)) continue;
      const msgs = await a.batiTalkMessages(rt.talkId).catch(() => null);
      if (!msgs?.length) continue;
      const merged = mergeMsgs(local?.msgs ?? [], msgs);
      if (local && merged.length === local.msgs.length) continue;
      const next: Talk = local ? { ...local, msgs: merged } : { id: rt.talkId, at: rt.talkAt, msgs: merged };
      all = [next, ...all.filter((t) => t.id !== rt.talkId)];
      st.sent[rt.talkId] = { ...st.sent[rt.talkId], ...Object.fromEntries(msgs.map((m) => [m.id, hashOf(m.msg)])) };
      changed = true;
    }
  }
  if (rooms) {
    for (const b of rooms) {
      const local = all.find((t) => t.id === b.id);
      const room = mergeRoom(local?.room, b);
      if (local && JSON.stringify(local.room) === JSON.stringify(room)) continue;
      const next: Talk = local ? { ...local, room } : { id: b.id, at: b.createdAt, msgs: [], room };
      all = [next, ...all.filter((t) => t.id !== b.id)];
      changed = true;
    }
  }
  if (changed) {
    replaceTalks(all);
    writeState(st);
  }
  return changed;
}

/** one talk's messages from the server, merged into the device's copy (opening a talk: maybe more on another device) */
export async function pullTalk(a: Api, id: string): Promise<Talk | null> {
  const msgs = await a.batiTalkMessages(id).catch(() => null);
  const all = talks();
  const local = all.find((t) => t.id === id);
  if (!local || !msgs?.length) return local ?? null;
  const merged = mergeMsgs(local.msgs, msgs);
  if (merged.length === local.msgs.length) return local;
  const next = { ...local, msgs: merged };
  replaceTalks([next, ...all.filter((t) => t.id !== id)]);
  return next;
}

/** pull, then send (one at a time) */
export function syncNow(a: Api | null = api): Promise<void> {
  if (!a) return Promise.resolve();
  if (busy) return busy;
  busy = (async () => {
    try {
      await pull(a);
      await flush(a);
    } catch {
      /* offline: next time */
    } finally {
      busy = null;
    }
  })();
  return busy;
}

/** starts following: a sync now, after each change to the talks (1.5 s later), and when the page comes back */
export function startTalkSync(a: Api): () => void {
  api = a;
  void syncNow(a);
  setTalksListener(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(a).catch(() => undefined), 1500);
  });
  const vis = () => document.visibilityState === 'visible' && void syncNow(a);
  document.addEventListener('visibilitychange', vis);
  return () => {
    setTalksListener(null);
    document.removeEventListener('visibilitychange', vis);
    if (timer) clearTimeout(timer);
    api = null;
  };
}

/** a room or talk deleted on this device: gone from the server too */
export async function dropRemote(a: Api, t: Talk): Promise<void> {
  const st = readState();
  delete st.sent[t.id];
  delete st.rooms[t.id];
  writeState(st);
  await (t.room ? a.dropRoomBookmark(t.id) : a.dropBatiTalk(t.id)).catch(() => undefined);
}
