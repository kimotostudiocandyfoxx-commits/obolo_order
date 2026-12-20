import type { InteriorWork, RoomState } from '@/lib/interior/model';
import { MEMBER_COLOR_IDS, memberColorOf, type MemberColorId } from '@/lib/planet/memberColor';
import { isPlanetId, type PlanetId } from '@/lib/planet/planets';
import type { UserPlaza } from '@/lib/planet/plazas';
import type { Media, WorkRef } from '@/lib/planet/work';
import type { ShowItem } from '@/lib/showtime/types';
import type { CorePlaza, CoreWork } from './types';

/**
 * Core DTO -> the web's existing types, so no scene changes: UserPlaza (plazas.ts), WorkRef (planet/work.ts), InteriorWork + RoomState
 * (interior/model.ts, the room the My-○○ door opens), ShowItem (showtime/types.ts). Pure; tested in mapping.test.ts and, against the real
 * server, in apps/core/test/webAdapter.contract.test.ts.
 */

/** the lab's mock keys for the six named people (?plaza=mio, ?visit=friend1, userIdOfName, a sky post's author 'u:ミオ') -> their display name */
const MOCK_KEY_NAMES: Record<string, string> = { mio: 'ミオ', sola: 'ソラ', haru: 'ハル', mina: 'ミナ', yuki: 'ユキ', riku: 'リク', friend1: 'ミオ', friend2: 'ソラ' };
/** the display name a mock key stands for (null for a key that is not one: a core id, or an empty string) */
export function nameOfMockKey(id: string): string | null {
  if (MOCK_KEY_NAMES[id]) return MOCK_KEY_NAMES[id];
  if (id.startsWith('u:') && id.length > 2) return id.slice(2);
  return null;
}

const colorOf = (c: string | null, userId: string): MemberColorId => ((MEMBER_COLOR_IDS as readonly string[]).includes(c ?? '') ? (c as MemberColorId) : memberColorOf(userId));

/**
 * One plaza of the core as the web's UserPlaza. `index` is the person's place in the core's list (friends first): the meadow's friend
 * figures are numbered by it (`who`: head and name come from who % 6). `ageClass` is never sent by the core; it is a constant here and never shown.
 */
export function plazaFromCore(p: CorePlaza, index: number): UserPlaza {
  const planetId: PlanetId = isPlanetId(p.planet) ? p.planet : 'jupiter';
  return {
    userId: p.userId,
    displayName: p.displayName,
    planetId,
    worksCount: p.worksCount,
    oshiTrees: p.oshi.slice(0, 8).map((o) => ({ categoryId: o.categoryId, word: o.word })),
    online: p.online,
    friendsOnly: p.friendsOnly,
    ageClass: '18+',
    who: index,
    roomKey: index % 2 ? 'friend2' : 'friend1',
    dachi: p.relation === 'dachi' || p.relation === 'self',
    memberColor: colorOf(p.memberColor, p.userId),
  };
}

/** a work as WorkRef: the core's DTO already has its shape; 0 = a normal work -> null, as the web's mocks do */
export function workFromCore(w: CoreWork): WorkRef {
  return {
    id: w.id,
    kind: w.kind,
    planet: w.planet && isPlanetId(w.planet) ? w.planet : null,
    authorId: w.authorId,
    authorName: w.authorName,
    title: w.title,
    cover: w.cover,
    media: w.media as Media,
    createdAt: w.createdAt,
    publishedAt: w.publishedAt,
    ...(w.categoryId ? { categoryId: w.categoryId } : {}),
    tags: w.tags,
    price: w.price ? w.price : null,
    pinned: w.pinned,
  };
}

/** a work inside the My-○○ room (lib/interior/model InteriorWork) */
export function interiorFromCore(w: CoreWork): InteriorWork {
  return { id: w.id, title: w.title, image: w.cover, createdAt: w.createdAt, planetId: w.planet, publishedAt: w.publishedAt, pinned: w.pinned, ...(w.price ? { price: w.price } : {}) };
}

/** the room the door opens: the works inside + the owner's rings as the folders (floors), in the ring order */
export function roomFromCore(inside: CoreWork[], plaza: Pick<CorePlaza, 'rings'>): RoomState {
  const works = inside.map(interiorFromCore);
  const have = new Set(works.map((w) => w.id));
  const floors = [...plaza.rings]
    .sort((a, b) => a.order - b.order)
    .map((r) => ({ id: r.id, name: r.name, workIds: r.workIds.filter((id) => have.has(id)) }))
    .filter((f) => f.workIds.length);
  return { works, floors };
}

/** a flying work as a Showtime post (the friends' pool and the host's sofa); a song is a 'music' post, an artwork 'art' */
export function showItemOf(w: WorkRef, o: { authorId?: string; gardenKey?: string } = {}): ShowItem {
  return {
    id: w.id,
    authorId: o.authorId ?? w.authorId,
    authorName: w.authorName,
    title: w.title,
    image: w.cover,
    createdAt: w.publishedAt ?? w.createdAt,
    kind: w.kind === 'song' ? 'music' : 'art',
    source: 'dachi',
    price: w.price ?? null,
    ...(o.gardenKey ? { gardenKey: o.gardenKey } : {}),
  };
}
