import type { CollectionSource, BrowseItem } from '@/lib/moon3d/collectionModel';
import { SAVED_MAX } from '@/lib/moon3d/collectionModel';
import { blockedLine } from '@/lib/bluena/bag';
import type { CardItem } from './workCard';

/**
 * Attachments in the duo chat as MESSAGES (pure, tested): the frame that keeps a picture's shape, the grid of up to 4, a short file name, the delivery states of my own attachment,
 * saving a RECEIVED item into my Bluena ('あつめた もの'; idempotent, respects the bag), reporting it, and the zoom limits of the full-screen viewer. Mock data only.
 */
/** a frame for a picture of width / height `aspect` inside maxW x maxH: the shape is kept, extreme shapes are limited (a thin strip is not allowed to become a needle) */
export function frameFor(aspect: number | undefined, maxW: number, maxH: number): { w: number; h: number } {
  const a = Math.min(2.4, Math.max(0.42, aspect && Number.isFinite(aspect) && aspect > 0 ? aspect : 1));
  let w = maxW, h = w / a;
  if (h > maxH) { h = maxH; w = h * a; }
  return { w: Math.round(w), h: Math.round(h) };
}
/** columns x rows for n = 1..4 thumbnails */
export const gridFor = (n: number): { cols: number; rows: number } => (n <= 1 ? { cols: 1, rows: 1 } : n === 2 ? { cols: 2, rows: 1 } : { cols: 2, rows: 2 });
/** a long file name shortened in the middle, keeping the extension: 'とてもながい…なまえ.jpg' */
export function shortName(name: string, max = 16): string {
  const cs = [...name];
  if (cs.length <= max) return name;
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 && name.length - dot <= 6 ? name.slice(dot) : '';
  const stem = [...name.slice(0, ext ? dot : name.length)];
  const keep = Math.max(2, max - [...ext].length - 1);
  const head = Math.ceil(keep * 0.6), tail = keep - head;
  return `${stem.slice(0, head).join('')}…${tail > 0 ? stem.slice(stem.length - tail).join('') : ''}${ext}`;
}

/** the delivery of my own attachment: sending (a soft sweep on the thumbnail) -> sent, or failed (a quiet retry tap with the thumbnail kept) */
export type Delivery = 'sending' | 'sent' | 'failed';
export const DELIVERY_MS = 900; // the mock's delay
export const nextDelivery = (d: Delivery, ok: boolean): Delivery => (d === 'sending' ? (ok ? 'sent' : 'failed') : d === 'failed' ? 'sending' : d);
export const canRetryDelivery = (d: Delivery, online: boolean): boolean => d === 'failed' && online;
export const deliveryNote = (d: Delivery, online: boolean): string | null => (d === 'failed' ? (online ? 'おくれなかったよ。タップで もういちど' : 'つながっていません。つながったら もういちど') : null);

/** received items: the state of the 'put it away in Bluena' action and of a report */
export type SaveState = 'idle' | 'saved' | 'full';
export type SaveResult = { lib: CollectionSource; state: 'saved' | 'already' | 'full'; note: string | null };
export const emptyLib = (): CollectionSource => ({ works: [], collected: [], folders: [], seq: 0 });
export const savedIdOf = (item: Pick<CardItem, 'id'>): string => `recv-${item.id}`;
export const isSaved = (lib: CollectionSource, item: Pick<CardItem, 'id'>): boolean => lib.collected.some((c) => c.workId === savedIdOf(item));
/** the quiet words on a saved item */
export const SAVED_JA = 'しまってあるよ';
/**
 * Put a received item (a picture / video / work card) away: a COPY under 'あつめた もの' (planet = the item's planet, author = the friend). Idempotent: the second press changes nothing ('already').
 * Respects the bag: when the bag is already over its size the existing over-quota line is the note and nothing is saved; the 8888-works cap too.
 */
export function saveReceived(lib: CollectionSource, item: CardItem, from: { id: string; name: string }, usage: { usedBytes: number; paidBytes: number; over: boolean; overBytes: number }, now: number): SaveResult {
  if (isSaved(lib, item)) return { lib, state: 'already', note: null };
  if (usage.over || lib.collected.length >= SAVED_MAX) return { lib, state: 'full', note: blockedLine({ ...usage, ratio: 1 }) };
  const id = savedIdOf(item);
  const work: BrowseItem = { id, title: item.title, kind: item.kind === 'song' ? 'song' : 'art', imageUrl: item.imageUrl, author: from.name, planet: item.planet ?? 'moon', mine: false, bytes: item.bytes ?? 0 };
  return { lib: { ...lib, works: [...lib.works, work], collected: [...lib.collected, { t: 'item', workId: id, addedAt: now }], seq: lib.seq + 1 }, state: 'saved', note: null };
}

/**
 * POLICY A (owner decision 12/22): when the SENDER unsends, the receiver's SAVED COPY goes too. The message is deleted for all participants and so is everything derived from it:
 * the work and its collected reference leave the receiver's library (idempotent; other items untouched). The server does the same for every copy it knows (`copies of this message`).
 */
export function removeSavedCopy(lib: CollectionSource, item: Pick<CardItem, 'id'>): CollectionSource {
  const id = savedIdOf(item);
  if (!lib.collected.some((c) => c.workId === id) && !lib.works.some((w) => w.id === id)) return lib;
  return { ...lib, works: lib.works.filter((w) => w.id !== id), collected: lib.collected.filter((c) => c.workId !== id), folders: lib.folders.map((f) => ({ ...f, items: f.items.filter((e) => (e.t === 'item' ? e.workId !== id : true)) })) };
}
/** a friend unsent a message I received: the entry becomes the placeholder (its content dropped) and every saved copy of its items is removed */
export function receiverSideUnsent<E extends { key: string; side: 'me' | 'them'; kind: string; cards?: CardItem[] }>(entries: readonly E[], lib: CollectionSource, key: string): { entries: E[]; lib: CollectionSource } {
  let l = lib;
  const out = entries.map((e) => {
    if (e.key !== key || e.side !== 'them' || e.kind !== 'cards') return e;
    for (const it of e.cards ?? []) l = removeSavedCopy(l, it);
    return { ...e, retracted: true, retractedAt: Date.now(), cards: undefined, chunks: [] } as E;
  });
  return { entries: out, lib: l };
}

/** a received item that was reported: its content is dropped from the displayed state (the item shows 'ひょうじしません') */
export type Reportable = { key: string; side: 'me' | 'them'; kind: 'text' | 'image' | 'cards'; cards?: unknown; chunks: unknown[]; reported?: boolean };
export const canReport = (e: Reportable): boolean => e.side === 'them' && e.kind === 'cards' && !e.reported;
export function reportEntry<E extends Reportable>(list: readonly E[], key: string): E[] {
  return list.map((e) => (e.key === key && canReport(e) ? { ...e, reported: true, cards: undefined, chunks: [] } : e));
}
export const REPORTED_JA = 'ひょうじしません';

/** the viewer's zoom limits and pan: a picture can be pinched between 1x and 5x and dragged only while it is bigger than the screen */
export const ZOOM = { min: 1, max: 5, dismissPx: 90 } as const;
export const clampZoom = (z: number): number => Math.min(ZOOM.max, Math.max(ZOOM.min, z));
export function clampPan(pan: number, zoom: number, viewSize: number): number {
  const lim = (viewSize * (zoom - 1)) / 2;
  return Math.min(lim, Math.max(-lim, pan));
}
/** a downward swipe closes the viewer only from the unzoomed picture */
export const shouldDismiss = (dy: number, zoom: number): boolean => zoom <= 1.01 && dy >= ZOOM.dismissPx;
