import { TITLES } from '@/lib/trip3d/works';
import { titleForImage } from '@/lib/trip3d/artTitles';
import { castCover } from '@/lib/planet/covers';

/** the lab's mock content of a friend (production: the member's real work): same indices as the preview card in MeadowLab */
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const NAMES = ['ミオ', 'ソラ', 'ハル', 'ミナ', 'ユキ', 'リク'];
/** the work number a friend shows: friend id * 5 + who (as the preview card does) */
export const workNo = (friendId: number, who: number) => friendId * 5 + who;
export const workSrcOf = (n: number) => castCover(CASTS[n % CASTS.length], Math.floor(n / CASTS.length));
export const workTitleOf = (n: number) => titleForImage(workSrcOf(n), TITLES[n % TITLES.length]);
export const friendNameOf = (who: number) => NAMES[((who % NAMES.length) + NAMES.length) % NAMES.length];

/** the picture an idle frame shows for a friend (the same mock work the tap card opens) */
export const friendFrameWork = (friendId: number, who: number) => ({ src: workSrcOf(workNo(friendId, who)), title: workTitleOf(workNo(friendId, who)), name: friendNameOf(who) });
