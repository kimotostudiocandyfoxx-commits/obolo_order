import { FAN, FLY_MS, GENRES, PAST_CAP, type CraftGenreId } from './config';

/** a member's 3D work as the scene sees it (core kind `model3d`, later; the lab uses the fake feed) */
export type CraftWork = { id: string; title: string; genre: CraftGenreId; author: { userId: string; displayName: string }; glb: string; /** front of the model -> +z */ yaw?: number; postedAt: number };
export interface CraftSource {
  /** my own past works, newest first, at most PAST_CAP */ ownPast(): Promise<CraftWork[]>;
  /** works of friends / oshi of one genre, posted within 88 h, newest first */ shelf(genre: CraftGenreId, limit: number): Promise<CraftWork[]>;
  /** works posted within 88 h that float round My Balloon */ around(limit: number): Promise<CraftWork[]>;
  keep(id: string): Promise<void>;
}
/** only works younger than 88 h fly (outside); mine older than that live inside */
export const flying = (w: readonly CraftWork[], now: number): CraftWork[] => w.filter((x) => now - x.postedAt < FLY_MS);

const M = (f: string) => `/lab/moon/items/${f}.glb`, Y = -Math.PI / 2;
/** sample models: the three made for this planet and some that are already in the app */
const MODELS: readonly { title: string; glb: string; yaw?: number; g: CraftGenreId }[] = [
  { title: 'ふうせんくまさん', glb: '/uranus-balloon/bear.glb', yaw: Y, g: 'figure' }, { title: 'なかよしの だい', glb: '/uranus-balloon/plinth.glb', yaw: Y, g: 'figure' }, { title: 'いけのほとりのおうち', glb: '/uranus-balloon/diorama.glb', yaw: Y, g: 'diorama' }, { title: 'ほしのぬいぐるみ', glb: M('star-plush'), g: 'creature' }, { title: 'わくせいスタンド', glb: M('planet-stand'), g: 'building' },
  { title: 'そらの望遠鏡', glb: M('telescope'), g: 'robot' }, { title: 'つきのランプ', glb: M('moon-lamp'), g: 'building' }, { title: 'つきのおはな', glb: M('moon-flower'), g: 'food' }, { title: 'パッチワークの机', glb: M('quilt-table'), g: 'fashion' }, { title: 'おてがみポスト', glb: M('moon-mailbox'), g: 'diorama' }, { title: 'みかづきブランコ', glb: M('crescent-swing'), g: 'vehicle' },
];
const WHO = ['もも', 'ゆず', 'そら', 'りん', 'はる', 'みお'], H = 3_600_000;
export function fakeSource(o: { past?: number; empty?: boolean; now?: number } = {}): CraftSource & { kept: string[] } {
  const now = o.now ?? Date.UTC(2027, 0, 2), kept: string[] = []; const mk = (i: number, own: boolean, genre: CraftGenreId | null, age: number): CraftWork => { const k = MODELS[i % MODELS.length]; return { id: `${own ? 'own' : 'oshi'}-${genre ?? 'all'}-${i}`, title: k.title, genre: genre ?? k.g, author: own ? { userId: 'me', displayName: 'わたし' } : { userId: `u${i % 6}`, displayName: WHO[i % 6] }, glb: k.glb, yaw: k.yaw, postedAt: now - age }; };
  return {
    kept, ownPast: async () => (o.empty ? [] : Array.from({ length: Math.min(PAST_CAP, o.past ?? 12) }, (_, i) => mk(i, true, null, (i + 4) * 24 * H))),
    shelf: async (g, n) => (o.empty ? [] : flying(Array.from({ length: Math.min(FAN, n) }, (_, i) => mk(i + GENRES.findIndex((x) => x.id === g), false, g, (i * 11 + 2) * H)), now)),
    around: async (n) => (o.empty ? [] : flying(Array.from({ length: n }, (_, i) => mk(i, false, null, (i * 9 + 1) * H)), now)),
    keep: async (id) => { if (!kept.includes(id)) kept.push(id); },
  };
}
