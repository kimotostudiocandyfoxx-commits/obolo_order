/**
 * SHOWTIME (design/spec/showtime.md): sit on the sofa next to My Tree and the posts of the people round you play by themselves.
 * The content model is per planet: each planet supplies a ContentProvider that returns the three sources (Jupiter: artworks).
 * Pure types; no DOM, no three.js.
 */

/** where a post comes from, in the order Showtime plays them */
export type ShowSource = 'dachi' | 'oshi' | 'oshiTree';
export const SOURCES: readonly ShowSource[] = ['dachi', 'oshi', 'oshiTree'];

/** what kind of post it is (Jupiter: an artwork; other planets add their own kinds later) */
export type ShowKind = 'art' | 'photo' | 'music' | 'text';

export type ShowItem = {
  id: string;
  authorId: string;
  authorName: string;
  title: string;
  /** the picture to show (an artwork; for other kinds: its cover) */
  image: string;
  /** ms since epoch (published to this planet) */
  createdAt: number;
  kind: ShowKind;
  source: ShowSource;
  /** optional: the visit key of the author's garden (lab: friend1 | friend2) */
  gardenKey?: string;
  /** FOR SALE: 8 (flat 8 yen per work); Showtime shows a for-sale work in its wrapped teaser form (the card's first tap unwraps it: the mock purchase) */
  price?: number | null;
  /** the oshi category the post belongs to (oshi / oshi-tree posts): a tree seat plays only its tree's posts */
  category?: string;
};

export type ShowPools = Record<ShowSource, ShowItem[]>;

/** who is watching and what they have pushed (the provider decides what "near My Tree" means on its planet) */
export type ProviderCtx = {
  planet: string;
  /** the viewer's own member id: their own posts never play */
  selfId: string;
  now: number;
  /** the viewer's pushed category ids (oshi) */
  pushed: string[];
  /** the viewer's ダチ near My Tree (the lab: the friends flying round My Tree) */
  dachi?: { id: string; name: string; seed: number }[];
  /** the oshi trees' butterflies (the lab: the friends round the 8 pushed trees) */
  treeFlyers?: { id: string; name: string; seed: number; category: string }[];
};

/** a planet's content for Showtime (Jupiter: lib/showtime/jupiterProvider.ts; the server-backed one takes the same shape) */
export interface ContentProvider {
  readonly planet: string;
  load(ctx: ProviderCtx): Promise<ShowPools>;
}
