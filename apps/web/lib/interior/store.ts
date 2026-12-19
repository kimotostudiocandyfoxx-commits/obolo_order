import { HOUR, type RoomState } from './model';
import { mockRoom, type MockOwner } from './mock';
import { titleForImage } from '@/lib/trip3d/artTitles';
import { AUTO_RING, fromStored, oneRing, toStored } from './rings';

/**
 * Lab persistence of the interior (localStorage mock; production: the server). Every read and write is guarded: private windows and
 * blocked storage fall back to the mock in memory.
 *   obolo.interior.v2.me     the owner's room: { works, floors }
 *   obolo.interior.seen.me   the owner's last visit (ms), for the moving-in flights
 *   obolo.bluena.inbox       visitors' keeps: [{ workId, collectedAt, folderId: null, stars: 0 }]
 */
const K = 'obolo.interior.v2.me';
const SEEN = 'obolo.interior.seen.me';
const INBOX = 'obolo.bluena.inbox';

function get(k: string): string | null {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
}
function set(k: string, v: string | null) {
  try {
    if (v == null) window.localStorage.removeItem(k);
    else window.localStorage.setItem(k, v);
  } catch {
    /* storage unavailable: memory only */
  }
}
const valid = (x: unknown): x is RoomState => {
  const s = x as RoomState;
  return !!s && Array.isArray(s.works) && Array.isArray(s.floors) && s.works.every((w) => w && typeof w.id === 'string' && typeof w.image === 'string') && s.floors.every((f) => f && typeof f.id === 'string' && Array.isArray(f.workIds));
};

/** the owner's room ('me' only is stored; friends and the empty lab room are always the mock) */
export function loadRoom(owner: MockOwner, now: number): RoomState {
  if (owner !== 'me') return mockRoom(owner, now);
  try {
    const s = get(K);
    const v = s ? JSON.parse(s) : null;
    // lab: older saved mocks carry titles that did not match their pictures
    if (valid(v)) return { ...v, works: v.works.map((w) => ({ ...w, title: titleForImage(w.image, w.title) })) };
  } catch {
    /* fall through */
  }
  const m = mockRoom(owner, now);
  saveRoom(owner, m);
  return m;
}
export const saveRoom = (owner: MockOwner, s: RoomState) => owner === 'me' && set(K, JSON.stringify(s));
export const resetRoom = () => (set(K, null), set(SEEN, null));

/** the last visit (default: 12 h ago, so the mock's three fresh arrivals fly in on the first visit) */
export function lastSeen(now: number): number {
  const v = Number(get(SEEN));
  return Number.isFinite(v) && v > 0 ? v : now - 12 * HOUR;
}
export const markSeen = (now: number) => set(SEEN, String(now));

export type InboxItem = { workId: string; collectedAt: number; folderId: null; stars: 0 };
export function keepToInbox(workId: string, now: number): number {
  let list: InboxItem[] = [];
  try {
    const v = JSON.parse(get(INBOX) ?? '[]');
    if (Array.isArray(v)) list = v;
  } catch {
    /* empty */
  }
  if (!list.some((x) => x.workId === workId)) list.push({ workId, collectedAt: now, folderId: null, stars: 0 });
  set(INBOX, JSON.stringify(list));
  return list.length;
}
export function unkeep(workId: string) {
  try {
    const v = JSON.parse(get(INBOX) ?? '[]');
    if (Array.isArray(v)) set(INBOX, JSON.stringify(v.filter((x: InboxItem) => x.workId !== workId)));
  } catch {
    /* empty */
  }
}

/** the viewer's own interior settings: whether the first-visit hints were seen (round / square is the shared lib/frame/shape setting) */
export type InteriorSettings = { hints: boolean };
const SET = 'obolo.interior.settings';
export function loadSettings(): InteriorSettings {
  try {
    const v = JSON.parse(get(SET) ?? '{}');
    return { hints: !!v.hints };
  } catch {
    return { hints: false };
  }
}
export const saveSettings = (s: InteriorSettings) => set(SET, JSON.stringify(s));

// ---- the rings mode (lib/interior/rings.ts, owner 2026-12-19): its own key, the server-ready shape { works, rings: [{ id, name, order, workIds }] }
const KR = 'obolo.interior.rings.v1.me';
/** the owner's rings ('me' is stored; a fresh 'me' starts with ONE ring that every work past 88 h flows into). Friends: their mock floors,
 *  the first one acting as the auto-fill ring. */
export function loadRings(owner: MockOwner, now: number): RoomState {
  if (owner !== 'me') {
    const m = mockRoom(owner, now);
    return { ...m, floors: m.floors.map((f, i) => (i === 0 ? { ...f, id: AUTO_RING } : f)) };
  }
  try {
    const s = get(KR);
    const v = s ? fromStored(JSON.parse(s)) : null;
    if (v) return { ...v, works: v.works.map((w) => ({ ...w, title: titleForImage(w.image, w.title) })) };
  } catch {
    /* fall through */
  }
  const m = oneRing(mockRoom(owner, now));
  saveRings(owner, m);
  return m;
}
export const saveRings = (owner: MockOwner, s: RoomState) => owner === 'me' && set(KR, JSON.stringify(toStored(s)));
export const resetRings = () => set(KR, null);
