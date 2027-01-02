import { bestAndRotating } from '@/lib/oshi/gallery';
import { FLY_MS, GENRES, PAST_CAP, type CraftGenreId } from './config';

/** a member's 3D work as the scene sees it (core kind `model3d`, later; the lab uses the fake feed) */
export type CraftWork = { id: string; title: string; genre: CraftGenreId; author: { userId: string; displayName: string }; glb: string; /** front of the model -> +z */ yaw?: number; postedAt: number; /** how many viewers keep it in Bluena (only used in aggregate, to pick the 88; never shown) */ keeps?: number };
export interface CraftSource {
  /** my own past works, newest first, at most PAST_CAP */ ownPast(): Promise<CraftWork[]>;
  /** what an oshi balloon holds inside: works of its genre by oshi and friends (never strangers) older than 88 h (the room shows `curated` of them) */ shelf(genre: CraftGenreId, limit: number): Promise<CraftWork[]>;
  /** works posted within 88 h: they float outside, round My Balloon (no genre) or round the oshi balloon of a genre */ around(limit: number, genre?: CraftGenreId): Promise<CraftWork[]>;
  keep(id: string): Promise<void>; /** the feed's clock (default: now) */ now?(): number;
  /** 推す: the one heart of a 推しのバルーン */ pushed(genre: CraftGenreId): Promise<boolean>; push(genre: CraftGenreId, on: boolean): Promise<void>;
}
/** the 88 of a 推しのバルーン: the same rule as in Jupiter's oshi trees (lib/oshi/gallery.ts: 44 most kept + 44 that passed 88 h most recently), without rank numbers */
export const curated = (w: readonly CraftWork[], now: number): CraftWork[] => { const by = new Map(w.map((x) => [x.id, x] as const)); return bestAndRotating(w.map((x) => ({ id: x.id, title: x.title, image: '', authorName: x.author.displayName, createdAt: x.postedAt, keeps: x.keeps ?? 0 })), PAST_CAP, now).flatMap((p) => by.get(p.id) ?? []); };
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
  const hearts = new Set<CraftGenreId>();
  const now = o.now ?? Date.UTC(2027, 0, 2), kept: string[] = []; const mk = (i: number, own: boolean, genre: CraftGenreId | null, age: number): CraftWork => { const k = MODELS[i % MODELS.length]; return { id: `${own ? 'own' : 'oshi'}-${genre ?? 'all'}-${i}`, title: k.title, genre: genre ?? k.g, author: own ? { userId: 'me', displayName: 'わたし' } : { userId: `u${i % 6}`, displayName: WHO[i % 6] }, glb: k.glb, yaw: k.yaw, postedAt: now - age, keeps: (i * 7) % 23 }; };
  return {
    kept, ownPast: async () => (o.empty ? [] : Array.from({ length: Math.min(PAST_CAP, o.past ?? 12) }, (_, i) => mk(i, true, null, (i + 4) * 24 * H))),
    shelf: async (g, n) => (o.empty ? [] : Array.from({ length: Math.min(14, n) }, (_, i) => mk(i + GENRES.findIndex((x) => x.id === g), false, g, (i + 5) * 20 * H))),
    around: async (n, g) => (o.empty ? [] : flying(Array.from({ length: n }, (_, i) => { const w = mk(i + (g ? GENRES.findIndex((x) => x.id === g) : 0), false, g ?? null, (i * 9 + 1) * H); return { ...w, id: `new-${w.id}` }; }), now)),
    now: () => now, pushed: async (g) => hearts.has(g), push: async (g, on) => { if (on) hearts.add(g); else hearts.delete(g); },
    keep: async (id) => { if (!kept.includes(id)) kept.push(id); },
  };
}
