import { CATEGORIES, type PushedTree } from '@/lib/trip3d/categoryTrees';
import { planetOf, type PlanetId } from './planets';
import { memberColorOf, type MemberColorId } from './memberColor';

/**
 * Every user's own plaza (マイ＜惑星名＞, RULEBOOK R-DATA-15 / R-PLANET-06 / R-PLAY-13; design/spec/visit-plaza.md): their My-○○ at the exact
 * centre, their up to 8 oshi-○○ round it, their works inside. A visitor (お客さん) sees the same scene built from this record.
 * Lab mock only (no server, R-OPEN-03): 5 users, picked by `?plaza=<userId>` or by tapping the mini on a work card. Pure, no DOM.
 */
/** stored only (R-DATA-17 is decided but to confirm: no age check / consent logic is built, R-OPEN-13) */
export type AgeClass = 'u15' | '15-17' | '18+';
export type OshiSpot = { categoryId: string; /** the uchiwa / sail word (their own word for the tree) */ word: string };
export type UserPlaza = {
  userId: string;
  displayName: string;
  planetId: PlanetId;
  /** works displayed inside their My-○○ (the tree's growth stage when ?treesize=visit) */
  worksCount: number;
  /** their pushed oshi-○○, up to 8 (category ids + their words) */
  oshiTrees: OshiSpot[];
  /** online now: their character stands by their My-○○ */
  online: boolean;
  /** the ダチのみ switch (one per user, default off; R-DATA-16): a stranger who is not their ダチ meets the calm note instead of the plaza */
  friendsOnly: boolean;
  ageClass: AgeClass;
  /** the mock friend figure they ride in a plaza (MeadowCanvas friend `who`: head = FRIEND_MEMBERS[who % 6], name = friendNameOf(who)) */
  who: number;
  /** which mock works room their My-○○ door opens (lib/interior/mock.ts MockOwner) */
  roomKey: 'friend1' | 'friend2';
  /** is this user the viewer's ダチ (mock; the server decides later) */
  dachi: boolean;
  /** their member colour (one of 8, lib/planet/memberColor.ts): tints their My Tree foliage / My Island conch; visitors see it */
  memberColor: MemberColorId;
};
/** the viewer's own member colour in the lab mock: none set yet (null = the plain painted My Tree green and the plain pink conch;
 *  the default for users without a set colour is decided later, owner 12/19); ?mcolor=<id> overrides */
export const OWN_MOCK_MEMBER_COLOR: MemberColorId | null = null;

/** the plaza's name: マイ + the planet's name (R-PLANET-06) */
export const PLAZA_NAMES: Record<PlanetId, string> = {
  jupiter: 'マイジュピター', saturn: 'マイサターン', mercury: 'マイマーキュリー', venus: 'マイビーナス',
  pluto: 'マイプルート', mars: 'マイマーズ', uranus: 'マイウラヌス', neptune: 'マイネプチューン',
};
/** a user's OWN plaza only (マイ = the speaker's own; owner 12/19) */
export const plazaNameOf = (planet: string): string => PLAZA_NAMES[planetOf(planet).id];
/** the planet's short katakana name (ジュピター, マーキュリー ...): the own plaza name without マイ */
export const planetKanaOf = (planet: string): string => plazaNameOf(planet).replace(/^マイ/, '');
/** someone else's plaza as a visitor sees it: ＜名前＞の＜惑星名＞ (「ミオのジュピター」; never マイ for another's place, owner 12/19) */
export const othersPlazaName = (displayName: string, planet: string): string => `${displayName}の${planetKanaOf(planet)}`;

type Base = Omit<UserPlaza, 'planetId' | 'oshiTrees'> & { oshi: Partial<Record<PlanetId, OshiSpot[]>> };
const s = (pairs: [string, string][]): OshiSpot[] => pairs.map(([categoryId, word]) => ({ categoryId, word }));
/** the 6 named mock users (names follow the friend figures' names in lib/meadow/cutinWork NAMES: who % 6 -> ミオ ソラ ハル ミナ ユキ リク) */
const USERS: Base[] = [
  {
    userId: 'mio', memberColor: 'sakura', displayName: 'ミオ', who: 6, roomKey: 'friend1', worksCount: 42, online: true, friendsOnly: false, ageClass: '18+', dachi: true,
    oshi: {
      jupiter: s([['cat', 'ねこ'], ['illust', '水彩'], ['music', 'ギター'], ['cooking', 'おやつ'], ['travel', '海'], ['photo', '空'], ['fashion', '古着'], ['anime', 'ジブリ']]),
      mercury: s([['music', '弾き語り'], ['kpop', 'K-POP'], ['anime', 'アニソン'], ['game', 'ボカロ'], ['cat', 'ねこうた'], ['travel', '旅うた'], ['illust', 'ジャズ'], ['photo', 'ピアノ']]),
    },
  },
  {
    userId: 'sola', memberColor: 'sky', displayName: 'ソラ', who: 1, roomKey: 'friend2', worksCount: 9, online: false, friendsOnly: true, ageClass: '15-17', dachi: true,
    oshi: {
      jupiter: s([['game', 'ドット絵'], ['anime', 'ロボ'], ['sports', 'サッカー'], ['photo', '星空'], ['kpop', 'ダンス'], ['ramen', 'ラーメン'], ['travel', '電車'], ['music', 'EDM']]),
      mercury: s([['game', 'ゲーム曲'], ['anime', 'アニソン'], ['sports', '応援歌'], ['music', 'EDM'], ['kpop', 'K-POP'], ['photo', 'ローファイ'], ['ramen', '鼻うた'], ['travel', 'シティポップ']]),
    },
  },
  {
    userId: 'haru', memberColor: 'fuji', displayName: 'ハル', who: 8, roomKey: 'friend1', worksCount: 88, online: true, friendsOnly: false, ageClass: '18+', dachi: false,
    oshi: {
      jupiter: s([['kpop', 'K-Pop'], ['fashion', 'メイク'], ['photo', 'カフェ'], ['illust', '推し絵'], ['music', 'ライブ'], ['cooking', 'パン'], ['cat', 'うさぎ'], ['travel', '韓国']]),
      mercury: s([['kpop', 'K-POP'], ['music', '歌い手'], ['fashion', 'シティポップ'], ['illust', 'ボカロ'], ['photo', 'カフェ曲'], ['cooking', 'ジャズ'], ['cat', 'ゆるうた'], ['travel', '洋楽']]),
    },
  },
  {
    userId: 'mina', memberColor: 'tamago', displayName: 'ミナ', who: 3, roomKey: 'friend2', worksCount: 3, online: false, friendsOnly: false, ageClass: '18+', dachi: false,
    oshi: {
      jupiter: s([['anime', 'まんが'], ['illust', 'ちびキャラ'], ['cat', 'ねこ'], ['game', 'RPG'], ['cooking', 'スイーツ'], ['music', 'ボカロ'], ['photo', 'お花'], ['ramen', 'つけ麺']]),
      mercury: s([['anime', 'アニソン'], ['music', 'ボカロ'], ['illust', '歌い手'], ['game', 'ゲーム曲'], ['cat', '童謡'], ['cooking', 'ジャズ'], ['photo', 'クラシック'], ['ramen', '演歌']]),
    },
  },
  {
    userId: 'yuki', memberColor: 'mint', displayName: 'ユキ', who: 4, roomKey: 'friend2', worksCount: 20, online: true, friendsOnly: true, ageClass: 'u15', dachi: false,
    oshi: {
      jupiter: s([['cat', 'ねこ'], ['game', 'パズル'], ['anime', '魔法少女'], ['illust', 'らくがき'], ['sports', 'バスケ'], ['music', 'ピアノ'], ['cooking', 'おにぎり'], ['travel', '雪']]),
    },
  },
  {
    userId: 'riku', memberColor: 'coral', displayName: 'リク', who: 5, roomKey: 'friend1', worksCount: 14, online: false, friendsOnly: false, ageClass: '18+', dachi: false,
    oshi: {
      jupiter: s([['sports', 'スケボー'], ['photo', '夕やけ'], ['game', 'レトロ'], ['music', 'ロック'], ['ramen', '豚骨'], ['travel', '山'], ['anime', 'メカ'], ['illust', 'ペン画']]),
    },
  },
];

/** the oshi words for a planet that has no own mock yet: the category names (the plaza still shows THEIR pushed categories) */
function oshiFor(u: Base, planet: PlanetId): OshiSpot[] {
  return (u.oshi[planet] ?? u.oshi.jupiter ?? []).slice(0, 8);
}
export type PlazaProvider = {
  /** the named mock users' plazas on this planet */
  list: (planet: string) => UserPlaza[];
  /**
   * EVERY user id has a plaza on every planet (owner 12/19: no dead ends, plaza to plaza endlessly): the named users, else a deterministic
   * plaza generated from the id (name, oshi words, works count, online). Null only for an empty id. (Server later: the same shape.)
   */
  get: (userId: string | null | undefined, planet: string) => UserPlaza | null;
  /** the user behind a friend figure / butterfly (its `who`: the figure's head and name) */
  ofWho: (who: number, planet: string) => UserPlaza | null;
};
/** a user known only by a display name (an island post's author, a Showtime oshi flyer): their id */
export const userIdOfName = (name: string): string => USERS.find((u) => u.displayName === name)?.userId ?? `u:${name}`;
const GEN_NAMES = ['ナギ', 'コハル', 'ツムギ', 'レン', 'アオイ', 'ヒナタ', 'カイ', 'ルカ', 'シオン', 'ミツキ', 'ほたる', 'こむぎ', 'ゆず', 'もも'];
const hash = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
/** a deterministic plaza for any other id (the demo stands in for the server: the same id always gives the same plaza) */
function generated(userId: string): Base {
  const h = hash(userId);
  const name = userId.startsWith('u:') && userId.length > 2 ? userId.slice(2) : GEN_NAMES[h % GEN_NAMES.length];
  const cats = CATEGORIES.map((c, i) => ({ c, k: hash(`${userId}:${i}`) })).sort((a, b) => a.k - b.k).slice(0, 8).map((x) => x.c);
  return {
    userId, displayName: name, who: (h >>> 3) % 6, roomKey: h % 2 ? 'friend1' : 'friend2', worksCount: (h >>> 5) % 89, online: (h >>> 9) % 3 === 0,
    friendsOnly: false, ageClass: '18+', dachi: false, memberColor: memberColorOf(userId), oshi: { jupiter: cats.map((c) => ({ categoryId: c.id, word: c.name })) },
  };
}
const baseOf = (userId: string): Base => USERS.find((x) => x.userId === userId) ?? generated(userId);
export const mockPlazaProvider: PlazaProvider = {
  list: (planet) => USERS.map((u) => toPlaza(u, planetOf(planet).id)),
  get: (userId, planet) => (userId && userId !== 'me' ? toPlaza(baseOf(userId), planetOf(planet).id) : null),
  ofWho: (who, planet) => {
    const k = ((who % 6) + 6) % 6;
    const u = USERS.find((x) => x.who % 6 === k);
    return toPlaza(u ?? generated(`who:${k}`), planetOf(planet).id);
  },
};
function toPlaza(u: Base, planetId: PlanetId): UserPlaza {
  const { oshi: _o, ...rest } = u;
  return { ...rest, planetId, oshiTrees: oshiFor(u, planetId) };
}

/**
 * The provider every scene reads. Default: the mock above (exactly today's behaviour, no network). The core adapter (lib/core, behind
 * NEXT_PUBLIC_CORE_URL and ?core=1) installs itself here once, before the scenes mount, and uninstalls with `null` (flag off / unreachable).
 */
let installed: PlazaProvider | null = null;
export const installPlazaProvider = (p: PlazaProvider | null): void => void (installed = p);
export const getPlazaProvider = (): PlazaProvider => installed ?? mockPlazaProvider;

/** the older lab keys (?visit=friend1|friend2, Showtime's author chip gardenKey) -> plaza user ids (any other key is a user id itself) */
export const LEGACY_VISIT: Record<string, string> = { friend1: 'mio', friend2: 'sola' };
export const plazaIdOfKey = (key: string): string => LEGACY_VISIT[key] ?? key;
/** sessionStorage: a plaza asked for from a sky island (SkyLab flies you home first, then MeadowLab opens it) */
export const VISIT_NEXT_KEY = 'obolo.visitNext';
/** the plaza a lab URL asks for: ?plaza=<userId> (or the old ?visit=friend1|friend2); null = your own plaza */
export function plazaFromSearch(search: string, provider: PlazaProvider = getPlazaProvider(), planet = 'jupiter'): string | null {
  const q = new URLSearchParams(search);
  const id = q.get('plaza') ?? LEGACY_VISIT[q.get('visit') ?? ''] ?? null;
  // (the provider's own id for them: the mock answers with the same id, the core with its own, so ?plaza=mio and ?plaza=<id> meet)
  return (id && id !== 'me' ? provider.get(id, planet)?.userId : null) ?? null;
}

/** their oshi trees as the meadow's pushed list (world.ts treeSpots reads categoryId + word) */
export const plazaPushed = (p: UserPlaza): PushedTree[] => p.oshiTrees.map((o, i) => ({ categoryId: o.categoryId, pushedAt: i, word: o.word }));

/**
 * May the viewer fly there? R-DATA-16: ダチのみ off = anyone; on = only their ダチ. (Age rules R-DATA-17 are NOT applied here: no age or
 * consent mechanism exists yet, R-OPEN-13; the mock data just keeps under-15 users on ダチのみ.)
 */
export function canVisit(p: UserPlaza | null): { ok: true } | { ok: false; reason: 'friendsOnly' | 'none' } {
  if (!p) return { ok: false, reason: 'none' };
  if (p.friendsOnly && !p.dachi) return { ok: false, reason: 'friendsOnly' };
  return { ok: true };
}
/** the calm note for a ダチのみ plaza seen by a stranger (no button, fades by itself) */
export const friendsOnlyNote = (p: UserPlaza): string => `${othersPlazaName(p.displayName, p.planetId)}は ダチだけ`;

/**
 * the name of the plaza the sky's home island stands for (owner 12/19: 「マイジュピターに降りる」, never a generic マイホーム): your own
 * plaza = the planet's own-plaza name (マイジュピター, マイマーキュリー ...); while visiting a host (?plaza=) = 「<名前>の<惑星名>」
 */
export function skyHomeName(planet: string, search = typeof window !== 'undefined' ? window.location.search : '', provider: PlazaProvider = getPlazaProvider()): string {
  const host = plazaFromSearch(search, provider, planet);
  const g = host ? provider.get(host, planet) : null;
  return g ? othersPlazaName(g.displayName, planet) : plazaNameOf(planet);
}

/** a sky island's name (owner 12/19): 「<カテゴリ>の<惑星名>」 (ラーメンのジュピター, ボカロのマーキュリー), never 「〇〇の島」 */
export const islandLabel = (word: string, planet: string): string => `${word}の${planetKanaOf(planet)}`;
