import type { BrowseItem, CollectionSource } from '@/lib/moon3d/collectionModel';
import { workCardMeta, type CardItem } from '@/lib/moonchat/workCard';
import type { ChatApi } from '@/lib/core/chat/types';
import { bluenaStore, type BRes, type BluenaFail } from './store';

/**
 * The thin client API of Bluena for the screens that sit on top of it (the Moon furniture that flies a work to its planet, the shared Bluena icon, Bati's chat).
 * Nothing here draws anything and nothing keeps state: every call goes to `bluenaStore()` (the core with the core flag, the mock otherwise) or to the chat API it is handed.
 *
 *  - `listBluena`  : the member's whole shelf as one flat list (own works first, then kept ones), each item with what the furniture lane needs (work id, kind, owner, created_at, flight state)
 *  - `openItem`    : what a viewer needs to show one item (null = nothing to show: the file is gone)
 *  - `canFly`      : decision D3 (CONSISTENCY-PLAN §7): ONLY the member's own works that were never flown. A kept item (a friend's) can never be flown; neither can a work that was flown or taken back
 *                    (the core says ALREADY_POSTED). Flying itself is NOT here yet (the furniture lane adds the call to POST /v1/works/:id/post).
 *  - `sendToFriend`: a work card (kind 'work', `meta.wc`) into a chat; the same key on a retry returns the first message
 */
export type BluenaEntry = {
  /** the work id for the member's own works; the collect id for kept ones */
  id: string;
  /** 'voice' is added by the Saturn lane; every other part of this module treats an unknown kind as "not flyable" */
  kind: BrowseItem['kind'];
  source: 'made' | 'collected';
  title: string;
  imageUrl?: string;
  audioUrl?: string;
  author: string;
  /** the maker's user id (the owner for own works) */
  ownerId: string | null;
  /** ms since the epoch: made / kept at */
  createdAt: number;
  planet?: string;
  bytes?: number;
  /** own works only */
  fly?: 'ready' | 'posted' | 'back';
};

export type FlyVerdict = { ok: true } | { ok: false; reason: 'not_mine' | 'already_posted' | 'taken_back' | 'kind' };

export function entryOf(it: BrowseItem, at = 0): BluenaEntry | null {
  if (it.kind === 'bundle') return null;
  return {
    id: it.id, kind: it.kind, source: it.mine ? 'made' : 'collected', title: it.title, imageUrl: it.imageUrl, audioUrl: it.audioUrl, author: it.author,
    ownerId: it.authorId ?? null, createdAt: at, planet: it.planet, bytes: it.bytes, ...(it.fly ? { fly: it.fly } : {}),
  };
}

/** can this item be flown to a planet (D3)? The reason is for the screen's one calm line, never an error. */
export function flyVerdict(it: Pick<BluenaEntry, 'source' | 'kind' | 'fly'>): FlyVerdict {
  if (it.source !== 'made') return { ok: false, reason: 'not_mine' };
  if (it.kind !== 'art' && it.kind !== 'song') return { ok: false, reason: 'kind' }; // Jupiter takes pictures, Mercury songs; voices go to Saturn by being heard, not by flying
  if (it.fly === 'posted') return { ok: false, reason: 'already_posted' };
  if (it.fly === 'back') return { ok: false, reason: 'taken_back' };
  return { ok: true };
}
export const canFly = (it: Pick<BluenaEntry, 'source' | 'kind' | 'fly'>): boolean => flyVerdict(it).ok;
/** the planet an item flies to (picture -> Jupiter, song -> Mercury); null = it does not fly */
export const flyTarget = (it: Pick<BluenaEntry, 'kind'>): 'jupiter' | 'mercury' | null => (it.kind === 'art' ? 'jupiter' : it.kind === 'song' ? 'mercury' : null);

/** the library -> a flat list, own works first (newest first as the core sorts them), then kept ones */
export function entriesOf(lib: CollectionSource): BluenaEntry[] {
  const at = new Map(lib.collected.map((r) => [r.workId, r.addedAt]));
  const out: BluenaEntry[] = [];
  for (const w of lib.works) { const e = entryOf(w, at.get(w.id) ?? 0); if (e) out.push(e); }
  return out;
}
export async function listBluena(): Promise<BRes<BluenaEntry[]>> {
  const r = await bluenaStore().load();
  return r.ok ? { ok: true, value: entriesOf(r.value) } : r;
}

export type Openable = { kind: BluenaEntry['kind']; title: string; imageUrl?: string; audioUrl?: string; author: string; mine: boolean };
export function openItem(it: BluenaEntry): Openable | null {
  if (it.kind === 'song' ? !it.audioUrl : !it.imageUrl) return null; // the file is not there: nothing broken is ever shown
  return { kind: it.kind, title: it.title, imageUrl: it.imageUrl, audioUrl: it.audioUrl, author: it.author, mine: it.source === 'made' };
}

/** the card a chat shows for an item (bundles and voices are not sent: the picker offers pictures and songs) */
export const cardOf = (it: BluenaEntry): CardItem | null => (it.kind === 'art' || it.kind === 'song' ? { id: it.id, title: it.title, kind: it.kind, imageUrl: it.imageUrl } : null);

export type SendFail = BluenaFail | { code: 'NOT_SENDABLE' };
/** send items from the shelf into a chat as ONE work card (max 4). `key` makes a retry return the first message. */
export async function sendToFriend(api: Pick<ChatApi, 'send'>, threadId: string, items: readonly BluenaEntry[], key?: string): Promise<{ ok: true; messageId: string; replay: boolean } | { ok: false; error: SendFail }> {
  const cards = items.map(cardOf).filter((c): c is CardItem => !!c);
  const wc = workCardMeta(cards);
  if (!wc) return { ok: false, error: { code: 'NOT_SENDABLE' } };
  try {
    const r = await api.send(threadId, { kind: 'work', workId: wc.workId, meta: wc.meta }, key);
    return { ok: true, messageId: r.message.id, replay: r.replay };
  } catch (e) {
    return { ok: false, error: { code: 'NETWORK', status: (e as { status?: number })?.status ?? 0 } };
  }
}
/** a friend's id instead of a thread: opens (or finds) the one-to-one chat first */
export async function sendToFriendId(api: Pick<ChatApi, 'send' | 'openDm'>, friendId: string, items: readonly BluenaEntry[], key?: string) {
  try { return sendToFriend(api, (await api.openDm(friendId)).id, items, key); } catch { return { ok: false as const, error: { code: 'NETWORK' as const, status: 0 } }; }
}

/** open Bluena from anywhere: the follower pair's shelf (components/follower/PlanetFollowers.tsx) and the plaza's own shelf listen for this event; the Bluena that follows you sends it when tapped */
export const OPEN_BLUENA = 'openBluena';
export function openBluena(): void { try { window.dispatchEvent(new CustomEvent(OPEN_BLUENA)); } catch { /* no window */ } }
