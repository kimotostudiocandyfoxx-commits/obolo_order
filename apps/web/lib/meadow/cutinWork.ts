import { TITLES } from '@/lib/trip3d/works';

/** the lab's mock content of a friend (production: the member's real work): same indices as the preview card in MeadowLab */
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
const NAMES = ['ミオ', 'ソラ', 'ハル', 'ミナ', 'ユキ', 'リク'];
/** the work number a friend shows: friend id * 5 + who (as the preview card does) */
export const workNo = (friendId: number, who: number) => friendId * 5 + who;
export const workSrcOf = (n: number) => `/planets/cast/${CASTS[n % CASTS.length]}/art.webp`;
export const workTitleOf = (n: number) => TITLES[n % TITLES.length];
export const friendNameOf = (who: number) => NAMES[((who % NAMES.length) + NAMES.length) % NAMES.length];
