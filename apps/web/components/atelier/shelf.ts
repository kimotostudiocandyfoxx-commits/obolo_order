import type { AtelierKind } from '@/lib/atelier/unlock';
import type { Msg, Work } from './work';

/**
 * Bluena's folders that live on this device (M-R211): your looks, {bati}'s dress-ups, lookups and pictures — and, in
 * the review demo, songs (the demo has no song server). Kept as the card itself, so a folder item can be opened
 * again. The past talks (left drawer) are kept apart from the works.
 */
const SHELF_KEY = 'obolo.atelier.shelf.v1';
const TALKS_KEY = 'obolo.atelier.talks.v1';

function read<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private window / full: the item stays in the talk only */
  }
}

export const LOCAL_KINDS: AtelierKind[] = ['look', 'bati', 'lookup', 'image'];

export function shelf(): Work[] {
  return read<Work[]>(SHELF_KEY, []);
}
export function putShelf(w: Work) {
  write(SHELF_KEY, [w, ...shelf().filter((x) => x.id !== w.id)].slice(0, 200));
}
export function dropShelf(id: string) {
  write(SHELF_KEY, shelf().filter((x) => x.id !== id));
}

/**
 * client 2026-12-09 (rooms.ts): `room` — a magic room (one work's own talk); `carry` — the request it was opened with,
 * taken by the room once when it opens (then dropped)
 */
export type Talk = { id: string; at: string; msgs: Msg[]; room?: import('./rooms').Room; carry?: { kind: AtelierKind; content: string; mats?: Work[] } };
/** client 2026-12-09 (talkSync.ts): told after the talks change here (not after a sync writes them) */
let talksListener: (() => void) | null = null;
export function setTalksListener(fn: (() => void) | null) {
  talksListener = fn;
}
const changed = () => {
  try {
    talksListener?.();
  } catch {
    /* the sync's trouble is never the talk's */
  }
};
/** the sync's own write (the server's messages and rooms merged in) */
export function replaceTalks(all: Talk[]) {
  write(TALKS_KEY, all.slice(0, 80));
}
export function talks(): Talk[] {
  return read<Talk[]>(TALKS_KEY, []);
}
export function saveTalk(t: Talk) {
  if (!t.room && !t.msgs.some((m) => m.who === 'me')) return;
  const old = talks().find((x) => x.id === t.id);
  // the room's marks (its title, done / seen / told) may have been written by the job host or the lobby meanwhile
  const room = t.room || old?.room ? { ...old?.room, ...t.room } as Talk['room'] : undefined;
  write(TALKS_KEY, [{ ...t, ...(room ? { room } : {}) }, ...talks().filter((x) => x.id !== t.id)].slice(0, 60));
  changed();
}

/** client 2026-12-09: talks the member deleted (a room, or the lobby's) — gone from this device; the server copy goes via talkSync.dropRemote */
export function removeTalks(ids: readonly string[]): Talk[] {
  const gone = talks().filter((x) => ids.includes(x.id));
  write(TALKS_KEY, talks().filter((x) => !ids.includes(x.id)));
  return gone;
}

/** client 2026-12-09: a room's marks (title, newest work, done / seen / told), wherever it is written from */
export function patchRoom(talkId: string, patch: Partial<import('./rooms').Room>) {
  const all = talks();
  if (!all.some((x) => x.id === talkId && x.room)) return;
  write(TALKS_KEY, all.map((x) => (x.id === talkId && x.room ? { ...x, room: { ...x.room, ...patch } } : x)));
  changed();
}

/** M-R253 §4: a card finished while its talk was not open (the job host) is written into the saved talk */
export function patchTalkWork(talkId: string | undefined, w: Work) {
  const all = talks();
  const t = all.find((x) => x.id === talkId) ?? all.find((x) => x.msgs.some((m) => m.who === 'work' && m.work.id === w.id));
  if (!t) return;
  const msgs = t.msgs.some((m) => m.who === 'work' && m.work.id === w.id) ? t.msgs.map((m) => (m.who === 'work' && m.work.id === w.id ? { ...m, work: w } : m)) : [...t.msgs, { id: `m-${w.id}`, who: 'work' as const, work: w }];
  const room = t.room && w.status === 'ready' ? { ...t.room, workId: w.id, ...(w.title ? { title: w.title } : {}), ...(w.image || w.poster ? { thumb: (w.image || w.poster) ?? undefined } : {}), doneAt: t.room.workId === w.id && t.room.doneAt ? t.room.doneAt : new Date().toISOString() } : t.room;
  write(TALKS_KEY, all.map((x) => (x.id === t.id ? { ...x, msgs, ...(room ? { room } : {}) } : x)));
  changed();
}

/** the talk a work was made in (by its card, or the job it waits for) */
export function talkWith(pred: (w: Work) => boolean): Talk | undefined {
  return talks().find((t) => t.msgs.some((m) => m.who === 'work' && pred(m.work)));
}
