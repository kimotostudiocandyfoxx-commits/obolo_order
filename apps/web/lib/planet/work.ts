import type { Post } from '@/lib/sky/posts';
import type { OshiPost } from '@/lib/oshi/gallery';
import type { InteriorWork } from '@/lib/interior/model';
import type { ShowItem } from '@/lib/showtime/types';
import type { Work as TripWork } from '@/lib/trip3d/works';
import type { PlanetId, WorkKind } from './planets';

/**
 * PlanetKit: ONE work type for every planet and every scene (all-planets plan P0.2). The five older post types of the Jupiter lab
 * (sky island posts, oshi gallery posts, My Tree room works, Showtime items, trip works) map onto it with the adapters below; new
 * code takes a WorkRef. `cover` is always an image (thumbnails, atlases, 3D plates); `media` says how the work plays (the per-kind
 * players come in P2). Counts that are never shown (keeps) stay internal; no rank fields exist.
 */
export type Highlight = { start: number; len: number; clip?: string };
export type Media =
  | { t: 'art'; src: string }
  | { t: 'voice'; src: string; sec: number; text?: string; photo?: string }
  | { t: 'audio'; src: string; sec: number; cover: string; hl: Highlight; lyrics?: string }
  | { t: 'video'; src: string; poster: string; sec: number; hl: Highlight }
  | { t: 'text'; cover: string; pages: { img?: string; text?: string }[] }
  | { t: 'model3d'; src: string; cover: string }
  | { t: 'game'; cover: string; entry: string; demo?: { src: string; poster: string } };

export type WorkRef = {
  id: string;
  kind: WorkKind;
  /** the planet it is published on (null = private, on the Moon) */
  planet: PlanetId | null;
  authorId: string;
  authorName: string;
  title: string;
  cover: string;
  media: Media;
  createdAt: number;
  publishedAt: number | null;
  categoryId?: string;
  subId?: string;
  tags?: string[];
  /** internal (the oshi 44 best): never shown */
  keeps?: number;
  /** FOR SALE: 8 (a flat 8 yen per work); null / undefined = a normal work */
  price?: number | null;
  pinned?: boolean;
};

const art = (src: string): Media => ({ t: 'art', src });
const base = (planet: PlanetId | null) => ({ kind: 'art' as const, planet });

/** a sky island post (lib/sky/posts.ts); `who` (mock member index) becomes the author id */
export const fromSkyPost = (p: Post, planet: PlanetId = 'jupiter'): WorkRef => ({
  ...base(planet), id: p.id, authorId: `m${p.who}`, authorName: p.name, title: p.title, cover: p.src, media: art(p.src), createdAt: p.createdAt, publishedAt: p.createdAt, tags: p.tags, price: p.price ?? null,
});
/** an oshi gallery post (lib/oshi/gallery.ts) */
export const fromOshiPost = (p: OshiPost, planet: PlanetId = 'jupiter', categoryId?: string): WorkRef => ({
  ...base(planet), id: p.id, authorId: `a:${p.authorName}`, authorName: p.authorName, title: p.title, cover: p.image, media: art(p.image), createdAt: p.createdAt, publishedAt: p.createdAt, keeps: p.keeps, price: p.price ?? null, ...(categoryId ? { categoryId } : {}),
});
/** a work in the owner's My-○○ room (lib/interior/model.ts); the owner is the author */
export const fromInteriorWork = (w: InteriorWork, owner: { id: string; name: string }): WorkRef => ({
  kind: 'art', planet: (w.planetId as PlanetId | null) ?? null, id: w.id, authorId: owner.id, authorName: owner.name, title: w.title, cover: w.image, media: art(w.image), createdAt: w.createdAt, publishedAt: w.publishedAt, pinned: w.pinned, price: w.price ?? null,
});
/** a Showtime item (lib/showtime/types.ts): its picture is the cover; other show kinds map to the nearest player */
export const fromShowItem = (s: ShowItem, planet: PlanetId = 'jupiter'): WorkRef => {
  const kind: WorkKind = s.kind === 'music' ? 'song' : s.kind === 'text' ? 'book' : 'art';
  const media: Media = kind === 'song' ? { t: 'audio', src: '', sec: 0, cover: s.image, hl: { start: 0, len: 12 } } : kind === 'book' ? { t: 'text', cover: s.image, pages: [] } : art(s.image);
  return { kind, planet, id: s.id, authorId: s.authorId, authorName: s.authorName, title: s.title, cover: s.image, media, createdAt: s.createdAt, publishedAt: s.createdAt, price: s.price ?? null };
};
/** a trip work (lib/trip3d/works.ts) of a member */
export const fromTripWork = (w: TripWork, author: { id: string; name: string }, planet: PlanetId = 'jupiter'): WorkRef => ({
  ...base(planet), id: w.id, authorId: author.id, authorName: author.name, title: w.title, cover: w.src, media: art(w.src), createdAt: w.createdAt, publishedAt: w.createdAt, price: w.price ?? null,
});

/** the picture a scene shows for any work (thumbnails, frames, atlases) */
export const coverOf = (w: WorkRef): string => w.cover;
