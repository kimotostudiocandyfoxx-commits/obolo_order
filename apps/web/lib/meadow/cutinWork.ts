import { TITLES } from '@/lib/trip3d/works';
import { titleForImage } from '@/lib/trip3d/artTitles';
import { isForSale, mockPriceOf } from '@/lib/work/sale';
import { castCover } from '@/lib/planet/covers';

/** the lab's mock content of a friend (production: the member's real work): same indices as the preview card in MeadowLab */
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const NAMES = ['ミオ', 'ソラ', 'ハル', 'ミナ', 'ユキ', 'リク'];
/** the work number a friend shows: friend id * 5 + who (as the preview card does) */
export const workNo = (friendId: number, who: number) => friendId * 5 + who;
/** the picture of work n: one cover per cast member (the idle atlas holds exactly these 12, so idle and card show the same picture) */
export const workSrcOf = (n: number) => castCover(CASTS[((n % CASTS.length) + CASTS.length) % CASTS.length], 0);
export const workTitleOf = (n: number) => titleForImage(workSrcOf(n), TITLES[n % TITLES.length]);
export const friendNameOf = (who: number) => NAMES[((who % NAMES.length) + NAMES.length) % NAMES.length];

/** the picture an idle frame shows for a friend (the same mock work the tap card opens) */
export const friendFrameWork = (friendId: number, who: number) => ({ src: workSrcOf(workNo(friendId, who)), title: workTitleOf(workNo(friendId, who)), name: friendNameOf(who) });

/** THE for-sale state of a friend's mock work: idle frame, tap card and Showtime all read it from here (8 = for sale, null = a normal work) */
export const friendPriceOf = (friendId: number, who: number): number | null => mockPriceOf(workNo(friendId, who));
/** is this friend's work for sale? (`workPrice` = the work's own price when a feed supplies one: null = a normal work; undefined = no feed, so the mock rule) */
export const friendIsSale = (friendId: number, who: number, workPrice?: number | null): boolean => isForSale(workPrice === undefined ? friendPriceOf(friendId, who) : workPrice);
/** the idle atlas cell of a friend's frame: picture 0..11, +12 when the work is for sale (the idle frame reads the same state as the card) */
export const idleCellOf = (friendId: number, who: number, pictures = 12): number => (((workNo(friendId, who) % pictures) + pictures) % pictures) + (friendIsSale(friendId, who) ? pictures : 0);
/** THE price a tap card shows: the feed's work when there is one (its null = a normal work, never the mock re-roll), else the plaza's mock */
export const cardPriceOf = (wk: { price?: number | null } | null, friendId: number, who: number): number | null => (wk ? wk.price ?? null : friendPriceOf(friendId, who));
