import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from '../db/db';
import { memberOshi } from '../db/schema-collect';
import { blocks, friendships, media, plazas, users, works, workVersions } from '../db/schema';
import { uuidv5 } from '../ids';
import { INSIDE_COUNT, hashStr, setSongTitles, castPic, flyingPlan, insidePlan, mockPriceOf, ringNameOf, showPic } from './mockAlign';

/**
 * Test users and works for the core-test environment (M1-PLAN §4). FICTIONAL people only; every row has test = true.
 * Deterministic ids (uuid v5 from a name) and upserts: running it again refreshes the times (so "flying" works fly again) and
 * never duplicates a row. It never runs outside CORE_ENV=test (checked by scripts/seed-test.ts and by assertSeedAllowed).
 */
const NS = '0b8a4b52-5d1c-4b0b-9a53-6f3a1c2d7e10';
export const seedId = (name: string): string => uuidv5(name, NS);

export function assertSeedAllowed(env: string | undefined): void {
  if (env !== 'test') throw new Error('The seed runs only with CORE_ENV=test');
}

type Oshi = [string, string][];
type SeedColor = 'sakura' | 'coral' | 'tamago' | 'wakaba' | 'mint' | 'sky' | 'fuji' | 'ruri';
/** the NEW avatar (migration 0021 / 0022): animal x colour (= `color`) x look x robe pattern; 'classic' is stored as NULL */
export interface SeedAvatar { animal: 'dog' | 'cat' | 'rabbit' | 'sheep' | 'wolf' | 'deer' | 'hamster' | 'koala'; look: 'soft' | 'normal' | 'bold'; robe: 'classic' | 'whitish' | 'ombre' | 'deep' | 'midnight' }
/** one controlled work: hours before the injected clock it was posted (null = private), plus the hidden states */
export interface PlanWork { h: number | null; takenBack?: boolean; held?: boolean; deleted?: boolean }
interface SeedUser {
  key: string;
  name: string;
  color: SeedColor | null;
  birthYear: number | null;
  /** the ダチのみ switch */
  friendsOnly: boolean;
  oshi: { jupiter?: Oshi; mercury?: Oshi };
  avatar?: SeedAvatar;
  /** a closed account (status 'deleted'): must never be shown to anyone */
  closed?: boolean;
  /** controlled works per planet (SEED-PLAN.md): used INSTEAD of the web-mock plans of the first six */
  plan?: { jupiter?: PlanWork[]; mercury?: PlanWork[] };
}
const av = (animal: SeedAvatar['animal'], look: SeedAvatar['look'], robe: SeedAvatar['robe']): SeedAvatar => ({ animal, look, robe });
const o = (pairs: Oshi) => pairs;
// the six named users follow the web's mock (apps/web/lib/planet/plazas.ts): ミオ ソラ ハル ミナ ユキ リク
export const SEED_USERS: SeedUser[] = [
  { key: 'mio', name: 'ミオ', color: 'sakura', birthYear: 1998, friendsOnly: false, avatar: av('cat', 'normal', 'classic'), oshi: {
    jupiter: o([['cat', 'ねこ'], ['illust', '水彩'], ['music', 'ギター'], ['cooking', 'おやつ'], ['travel', '海'], ['photo', '空'], ['fashion', '古着'], ['anime', 'ジブリ']]),
    mercury: o([['music', '弾き語り'], ['kpop', 'K-POP'], ['anime', 'アニソン'], ['game', 'ボカロ'], ['cat', 'ねこうた'], ['travel', '旅うた'], ['illust', 'ジャズ'], ['photo', 'ピアノ']]) } },
  { key: 'sola', name: 'ソラ', color: 'sky', birthYear: 2010, friendsOnly: true, avatar: av('wolf', 'bold', 'midnight'), oshi: {
    jupiter: o([['game', 'ドット絵'], ['anime', 'ロボ'], ['sports', 'サッカー'], ['photo', '星空'], ['kpop', 'ダンス'], ['ramen', 'ラーメン'], ['travel', '電車'], ['music', 'EDM']]),
    mercury: o([['game', 'ゲーム曲'], ['anime', 'アニソン'], ['sports', '応援歌'], ['music', 'EDM'], ['kpop', 'K-POP'], ['photo', 'ローファイ'], ['ramen', '鼻うた'], ['travel', 'シティポップ']]) } },
  { key: 'haru', name: 'ハル', color: 'fuji', birthYear: 1996, friendsOnly: false, avatar: av('rabbit', 'soft', 'ombre'), oshi: {
    jupiter: o([['kpop', 'K-Pop'], ['fashion', 'メイク'], ['photo', 'カフェ'], ['illust', '推し絵'], ['music', 'ライブ'], ['cooking', 'パン'], ['cat', 'うさぎ'], ['travel', '韓国']]),
    mercury: o([['kpop', 'K-POP'], ['music', '歌い手'], ['fashion', 'シティポップ'], ['illust', 'ボカロ'], ['photo', 'カフェ曲'], ['cooking', 'ジャズ'], ['cat', 'ゆるうた'], ['travel', '洋楽']]) } },
  { key: 'mina', name: 'ミナ', color: 'tamago', birthYear: 1995, friendsOnly: false, avatar: av('hamster', 'normal', 'whitish'), oshi: {
    jupiter: o([['anime', 'まんが'], ['illust', 'ちびキャラ'], ['cat', 'ねこ'], ['game', 'RPG'], ['cooking', 'スイーツ'], ['music', 'ボカロ'], ['photo', 'お花'], ['ramen', 'つけ麺']]),
    mercury: o([['anime', 'アニソン'], ['music', 'ボカロ'], ['illust', '歌い手'], ['game', 'ゲーム曲'], ['cat', '童謡'], ['cooking', 'ジャズ'], ['photo', 'クラシック'], ['ramen', '演歌']]) } },
  // a "young" ダチのみ plaza (data only: the under-15 rule is stored, there is no age UI in M1); Jupiter only
  { key: 'yuki', name: 'ユキ', color: 'mint', birthYear: 2012, friendsOnly: true, avatar: av('koala', 'soft', 'classic'), oshi: {
    jupiter: o([['cat', 'ねこ'], ['game', 'パズル'], ['anime', '魔法少女'], ['illust', 'らくがき'], ['sports', 'バスケ'], ['music', 'ピアノ'], ['cooking', 'おにぎり'], ['travel', '雪']]) } },
  { key: 'riku', name: 'リク', color: 'coral', birthYear: 1999, friendsOnly: false, avatar: av('dog', 'bold', 'deep'), oshi: {
    jupiter: o([['sports', 'スケボー'], ['photo', '夕やけ'], ['game', 'レトロ'], ['music', 'ロック'], ['ramen', '豚骨'], ['travel', '山'], ['anime', 'メカ'], ['illust', 'ペン画']]) } },
  // the test viewer: signs in with dev auth (or is linked to a real old test account by link-old-user)
  { key: 'viewer', name: 'テスト・ミツキ', color: 'wakaba', birthYear: 1994, friendsOnly: false, avatar: av('deer', 'normal', 'classic'), oshi: {} },
];

const sm = (c: [string, string][]) => ({ jupiter: o(c) });
const SM = (c: [string, string][]) => ({ jupiter: o(c), mercury: o(c) });
const W3: [string, string][] = [['cat', 'ねこ'], ['illust', 'らくがき'], ['photo', 'さんぽ']];
/**
 * The cast of the "my tree" checks (SEED-PLAN.md): fictional members with the NEW avatar. Group F = friends of the viewer, S = strangers (neither friend nor oshi), X = hidden on purpose.
 * Controlled times (hours before the clock): < 88 flying, >= 88 inside (88.0 is already inside), a few private / taken back / held / deleted.
 * Together with the first seven: every animal (8) and every robe (5) appears, every look (3) and all 8 colours.
 */
const EXTRA: SeedUser[] = [
  // --- F: friends of the viewer
  { key: 'nagi', name: 'ナギ', color: 'ruri', birthYear: 1990, friendsOnly: false, avatar: av('wolf', 'bold', 'midnight'), oshi: SM(W3), plan: { jupiter: [{ h: 2 }, { h: 40 }, { h: 87.9 }, { h: 88 }, { h: 150 }], mercury: [{ h: 6 }, { h: 200 }] } },
  { key: 'kana', name: 'カナ', color: 'sakura', birthYear: 1993, friendsOnly: false, avatar: av('cat', 'normal', 'classic'), oshi: sm(W3), plan: { jupiter: [{ h: 0.2 }, { h: 60 }] } },
  { key: 'tomo', name: 'トモ', color: 'tamago', birthYear: 1985, friendsOnly: false, avatar: av('dog', 'soft', 'whitish'), oshi: sm(W3), plan: { jupiter: [{ h: 87.95 }, { h: 120 }, { h: 300 }] } },
  { key: 'rin', name: 'リン', color: 'mint', birthYear: 1997, friendsOnly: false, avatar: av('rabbit', 'normal', 'ombre'), oshi: SM(W3), plan: { jupiter: [{ h: 10 }, { h: 70 }, { h: 100 }], mercury: [{ h: 5 }, { h: 95 }] } },
  { key: 'poro', name: 'ポロ', color: 'wakaba', birthYear: 2001, friendsOnly: false, avatar: av('sheep', 'soft', 'deep'), oshi: sm(W3), plan: { jupiter: [{ h: 86 }] } },
  { key: 'hana', name: 'ハナ', color: 'fuji', birthYear: 1988, friendsOnly: false, avatar: av('deer', 'normal', 'classic'), oshi: sm(W3), plan: { jupiter: [{ h: 100 }, { h: 200 }] } },
  { key: 'kou', name: 'コウ', color: 'sky', birthYear: 1992, friendsOnly: false, avatar: av('koala', 'bold', 'ombre'), oshi: sm(W3), plan: { jupiter: [{ h: 20, takenBack: true }, { h: 30 }] } },
  { key: 'mugi', name: 'ムギ', color: 'coral', birthYear: 1999, friendsOnly: false, avatar: av('hamster', 'normal', 'midnight'), oshi: sm(W3), plan: { jupiter: [{ h: 1 }, { h: 2 }, { h: 3, held: true }, { h: null }, { h: 5, deleted: true }] } },
  // a friend whose plaza is ダチのみ: a friend still sees it
  { key: 'sen', name: 'セン', color: 'sky', birthYear: 1991, friendsOnly: true, avatar: av('wolf', 'normal', 'deep'), oshi: sm(W3), plan: { jupiter: [{ h: 5 }, { h: 100 }] } },
  { key: 'yoru', name: 'ヨル', color: 'fuji', birthYear: 1994, friendsOnly: false, avatar: av('cat', 'bold', 'whitish'), oshi: {}, plan: {} },
  // --- S: strangers to the viewer (neither friend nor oshi)
  { key: 'aoi', name: 'アオ', color: 'sakura', birthYear: 1990, friendsOnly: false, avatar: av('dog', 'bold', 'classic'), oshi: SM(W3), plan: { jupiter: [{ h: 1 }, { h: 20 }, { h: 120 }], mercury: [{ h: 3 }] } },
  { key: 'mei', name: 'メイ', color: 'coral', birthYear: 1996, friendsOnly: false, avatar: av('cat', 'soft', 'whitish'), oshi: sm(W3), plan: { jupiter: [{ h: 2 }] } },
  { key: 'ren', name: 'レン', color: 'ruri', birthYear: 1987, friendsOnly: false, avatar: av('rabbit', 'normal', 'midnight'), oshi: sm(W3), plan: { jupiter: [{ h: 3 }, { h: 90 }] } },
  { key: 'ibu', name: 'イブ', color: 'mint', birthYear: 1995, friendsOnly: true, avatar: av('sheep', 'bold', 'ombre'), oshi: sm(W3), plan: { jupiter: [{ h: 4 }] } },
  { key: 'kuro', name: 'クロ', color: 'wakaba', birthYear: 1989, friendsOnly: false, avatar: av('wolf', 'normal', 'classic'), oshi: sm(W3), plan: { jupiter: [{ h: 6 }, { h: 100 }] } },
  { key: 'mizu', name: 'ミズ', color: 'tamago', birthYear: 2000, friendsOnly: false, avatar: av('deer', 'soft', 'deep'), oshi: sm(W3), plan: { jupiter: [{ h: 7 }] } },
  { key: 'yuzu', name: 'ユズ', color: 'fuji', birthYear: 1998, friendsOnly: true, avatar: av('koala', 'normal', 'whitish'), oshi: sm(W3), plan: { jupiter: [{ h: 8 }] } },
  { key: 'pochi', name: 'ポチ', color: 'sky', birthYear: 1986, friendsOnly: false, avatar: av('hamster', 'normal', 'classic'), oshi: SM(W3), plan: { jupiter: [{ h: 9 }], mercury: [{ h: 9 }] } },
  // an under-15 member: ダチのみ is forced on, whatever the stored switch
  { key: 'taro', name: 'タロ', color: 'mint', birthYear: 2016, friendsOnly: false, avatar: av('cat', 'soft', 'ombre'), oshi: sm(W3), plan: { jupiter: [{ h: 10 }] } },
  // --- X: hidden on purpose
  { key: 'yuu', name: 'ユウ', color: 'sakura', birthYear: 1992, friendsOnly: false, avatar: av('rabbit', 'soft', 'classic'), closed: true, oshi: sm(W3), plan: { jupiter: [{ h: 1 }, { h: 100 }] } }, // a closed account that WAS a friend
  { key: 'ban', name: 'バン', color: 'coral', birthYear: 1990, friendsOnly: false, avatar: av('dog', 'normal', 'deep'), oshi: sm(W3), plan: { jupiter: [{ h: 1 }, { h: 100 }] } }, // a friend the viewer blocked
  { key: 'pen', name: 'ペン', color: 'wakaba', birthYear: 1993, friendsOnly: false, avatar: av('sheep', 'normal', 'midnight'), oshi: sm(W3), plan: { jupiter: [{ h: 1 }] } }, // asked, not accepted: not a friend
];

SEED_USERS.push(...EXTRA);

const ART_TITLES = ['ゆうやけの帰り道', 'ねこのひるね', '水たまりの空', 'まどべの花', 'ひみつの階段', '朝のパン屋さん', 'ほしくずの夜', '雨あがりの駅', 'うみのにおい', '小さなロボット', 'みどりの坂道', 'こもれびの森', 'ふたりの傘', '夏のおわり', '白い猫と月', 'あめ玉の町', 'おひさまの畑', 'しずかな湖', 'ぼくの秘密基地', 'ゆきのひ'];
const SONG_TITLES = ['となりの風', '海ぞいのうた', 'ねむれない夜', '春のあしおと', 'ひかりの階段', 'ゆらゆら', '雨とカフェ', 'きみの帰る場所', '夜行バス', 'ささやかな朝', 'ふたつの影', 'まわり道', 'ほしのこもりうた', '夏のはじまり', '手のひらの月', 'あしたの空へ', 'ことばのない歌', 'しろい息', 'ゆめの続き', '小さな約束'];
const COVERS = ['candy', 'city', 'dawn', 'fire', 'forest', 'moon', 'ocean', 'rain', 'sakura', 'space'];
const SONG_SOURCE = 'dj-demo/mercury-pop.mp3';

/** the friend graph of the viewer (mutual rows) + the one-way request and the block (SEED-PLAN.md) */
export const VIEWER_FRIENDS = ['mio', 'sola', 'nagi', 'kana', 'tomo', 'rin', 'poro', 'hana', 'kou', 'mugi', 'sen', 'yoru', 'yuu', 'ban'] as const;
export const VIEWER_STRANGERS = ['haru', 'mina', 'yuki', 'riku', 'aoi', 'mei', 'ren', 'ibu', 'kuro', 'mizu', 'yuzu', 'pochi', 'taro'] as const;
/**
 * Person oshi (migration 0025, OWNER decision 2026-12-29: oshi includes people). The viewer oshi'd: `kuro mizu pochi` (open strangers: appear, relation 'oshi'), `and three that must show NOTHING: `ibu` (turned ダチのみ on after being followed: dormant), `ban` (blocked), `yuu` (closed account).
 * `mei aoi ren` oshi the VIEWER (they do not become visible to the viewer); kuro and mizu oshi each other; mio oshis kuro.
 */
export const VIEWER_OSHI_PEOPLE = ['kuro', 'mizu', 'pochi', 'ibu', 'ban', 'yuu'] as const;
export const VIEWER_OSHI_VISIBLE = ['kuro', 'mizu', 'pochi'] as const;
export const OSHI_PAIRS: [string, string][] = [...VIEWER_OSHI_PEOPLE.map((k): [string, string] => ['viewer', k]), ['aoi', 'viewer'], ['mei', 'viewer'], ['ren', 'viewer'], ['kuro', 'mizu'], ['mizu', 'kuro'], ['mio', 'kuro']];
/** shown to the viewer around the tree: the friends that are active, not blocked, with works */
export const VIEWER_HIDDEN = ['yuu', 'ban', 'pen'] as const;

export interface SeedMediaFile {
  key: string;
  /** path under apps/web/public (the file to copy into the test bucket under `key`) */
  source: string;
  mime: string;
  bytes: number;
  sha256: string;
}
export interface SeedResult {
  users: number;
  works: number;
  media: number;
  friendships: number;
  manifest: SeedMediaFile[];
}

const shard = (id: string) => id.slice(0, 2);
const keyOf = (ownerId: string, mediaId: string, ext: string) => `m/${shard(ownerId)}/${ownerId}/${mediaId}.${ext}`;

interface FileInfo { bytes: number; sha256: string }
function fileInfo(publicDir: string | null, rel: string): FileInfo {
  if (publicDir) {
    const p = join(publicDir, rel);
    if (existsSync(p)) return { bytes: statSync(p).size, sha256: createHash('sha256').update(readFileSync(p)).digest('hex') };
  }
  return { bytes: 0, sha256: createHash('sha256').update(rel).digest('hex') }; // no source file at hand: a stable stand-in
}

/** one work to write: where its picture comes from, when it was posted (null = private), and the hidden extras */
interface WorkSpec {
  name: string;
  pic: { rel: string; title: string | null };
  hoursAgo: number | null;
  price: number;
  takenBack?: boolean;
  held?: boolean;
  deleted?: boolean;
  /** index of the ring it sits in (inside works only) */
  ring?: number;
}

/** short fictional lines per genre (the text shown with a voice, at most 140 characters, no emoji, no AI word) */
export const SEED_VOICE_LINES: Readonly<Record<string, readonly string[]>> = {
  food: ['きょうはカレーを作ったよ、ちょっと辛め', 'コンビニの新しいおにぎり、ひとくちめの感想', 'おやつにホットケーキを焼いたはなし'],
  pet: ['うちの猫がごろごろ言ってるよ', 'さんぽ中の犬のうれしそうな声', 'ハムスターがひまわりの種をかじる音'],
  vent: ['きょうはちょっと疲れた、聞いてくれてありがとう', '電車が遅れてくたくたになったはなし', 'なんだかもやもやする夜のひとりごと'],
  retire: ['定年してから朝の散歩がたのしみになったよ', '畑の野菜がやっと実ったはなし', 'のんびりお茶を飲みながら近況ほうこく'],
  fan: ['きのうのライブ、最高だった！', '推しの新曲を聴いたはなしをさせて', 'グッズがぜんぶ届いたよ、うれしい'],
  game: ['やっとボスを倒したよ、手がふるえた', 'レトロゲームをひさしぶりに遊んだ感想', '友だちとのボイチャが楽しかったはなし'],
  murmur: ['今日はいい天気だなあ、とひとりごと', '帰り道の夕焼けがきれいだった', 'ふと思い出したむかしのはなし'],
  voiceplay: ['短い詩をゆっくり読んでみたよ', 'ねこの鳴きまねに挑戦しました', 'ちいさな物語をひとつ朗読します'],
};
const VOICE_GENRES = ['food', 'pet', 'vent', 'retire', 'fan', 'game', 'murmur', 'voiceplay'] as const;

/** 3 voices per member: hours since posting spread over the 88 h window plus one older (inside the member's own course only). Deterministic ids: running again refreshes the times. */
async function seedVoices(db: Db, key: string, ownerId: string, now: Date, manifest: Map<string, SeedMediaFile>, result: SeedResult, publicDir: string | null): Promise<void> {
  const HOUR = 3600_000;
  const base = hashStr(key);
  const hours = [2 + (base % 5), 14 + (base % 20), 95 + (base % 40)];
  for (let k = 0; k < 3; k++) {
    const genre = VOICE_GENRES[(base + k * 3) % VOICE_GENRES.length];
    const lines = SEED_VOICE_LINES[genre];
    const text = lines[(base + k) % lines.length];
    const name = `voice:${key}:${k}`;
    const wid = seedId(`work:${name}`);
    const mid = seedId(`work:${name}:main`);
    const fi = fileInfo(publicDir, SONG_SOURCE);
    const storageKey = keyOf(ownerId, mid, 'mp3');
    const sec = 18 + ((base + k * 7) % 30);
    await db.insert(media).values({ id: mid, ownerId, kind: 'audio', mime: 'audio/mpeg', bytes: fi.bytes, sha256: fi.sha256, storageKey, state: 'ready', meta: { seconds: sec }, test: true })
      .onConflictDoUpdate({ target: media.id, set: { bytes: fi.bytes, sha256: fi.sha256, state: 'ready' } });
    manifest.set(storageKey, { key: storageKey, source: SONG_SOURCE, mime: 'audio/mpeg', bytes: fi.bytes, sha256: fi.sha256 });
    result.media++;
    const postedAt = new Date(now.getTime() - hours[k] * HOUR);
    const row = { id: wid, ownerId, kind: 'voice', title: SATURN_TITLE[genre], genre, coverMediaId: null, currentVersion: 1, tags: [], categoryId: null, postedAt, takenBackAt: null, pinned: false, priceYen: 0, checkState: 'ok', test: true, createdAt: new Date(postedAt.getTime() - HOUR) };
    await db.insert(works).values(row).onConflictDoUpdate({ target: works.id, set: { postedAt, genre, title: row.title, createdAt: row.createdAt, checkState: 'ok', takenBackAt: null, deletedAt: null } });
    const payload = { sec, text };
    await db.insert(workVersions).values({ workId: wid, version: 1, mediaRefs: [{ role: 'audio', mediaId: mid }], payload, origin: {}, test: true })
      .onConflictDoUpdate({ target: [workVersions.workId, workVersions.version], set: { mediaRefs: [{ role: 'audio', mediaId: mid }], payload } });
    result.works++;
  }
}
const SATURN_TITLE: Readonly<Record<string, string>> = { food: 'たべもの', pet: 'ペット', vent: 'ぐち', retire: 'リタイア', fan: '推し活', game: 'ゲーム', murmur: 'ひとりごと', voiceplay: '声あそび' };

/** seeds users, friendships, plazas, media rows and works. `publicDir` = apps/web/public (to read sizes and hashes), or null. */
export async function seedTest(db: Db, o: { now?: Date; publicDir?: string | null } = {}): Promise<SeedResult> {
  const now = o.now ?? new Date();
  const publicDir = o.publicDir ?? null;
  const HOUR = 3600_000;
  const manifest = new Map<string, SeedMediaFile>();
  // the web's song titles for the record jackets (Mercury); without the file the seed's own titles are used
  const titlesFile = publicDir ? join(publicDir, '../lib/planetTemplate/castSongsMore.json') : null;
  setSongTitles(titlesFile && existsSync(titlesFile) ? JSON.parse(readFileSync(titlesFile, 'utf8')) : {});
  const result: SeedResult = { users: 0, works: 0, media: 0, friendships: 0, manifest: [] };

  for (const u of SEED_USERS) {
    const id = seedId(`user:${u.key}`);
    // the fictional "online" ones are shown online for good (last seen far ahead): a seeded person does not log out
    const lastSeenAt = u.key === 'mio' || u.key === 'haru' || u.key === 'yuki' ? new Date(now.getTime() + 3650 * 24 * HOUR) : null;
    const a = u.avatar;
    const look = a ? { avatarKind: 'animal', avatarId: a.animal, avatarLook: a.look, avatarRobe: a.robe === 'classic' ? null : a.robe, robeStyle: 'full', birthMonth: 6, profileCompletedAt: new Date(now.getTime() - 400 * 24 * HOUR) } : {};
    const status = u.closed ? 'deleted' : 'active';
    const values = { id, displayName: u.name, memberColor: u.color, birthYear: u.birthYear, friendsOnly: u.friendsOnly, kind: 'test', status, deletedAt: u.closed ? now : null, test: true, lastSeenAt, ...look };
    await db.insert(users).values(values).onConflictDoUpdate({ target: users.id, set: { displayName: u.name, memberColor: u.color, birthYear: u.birthYear, friendsOnly: u.friendsOnly, lastSeenAt, status, deletedAt: values.deletedAt, ...look, updatedAt: now } });
    result.users++;

    for (const planet of ['jupiter', 'mercury'] as const) {
      const oshi = u.oshi[planet];
      if (!oshi || (u.plan && !u.plan[planet] && !INSIDE_COUNT[u.key])) continue;
      const kind = planet === 'jupiter' ? 'art' : 'song';
      const titles = kind === 'art' ? ART_TITLES : SONG_TITLES;

      // the works of this plaza: flying (younger than 88 h), inside (the web mock's room), and three hidden extras that nobody sees
      const specs: WorkSpec[] = [];
      const controlled = u.plan?.[planet];
      const inside = controlled ? [] : insidePlan(u.key, INSIDE_COUNT[u.key] ?? 0);
      if (controlled) controlled.forEach((x, k) => specs.push({ name: `c:${k}`, pic: castPic(hashStr(u.key) + k * 5, planet), hoursAgo: x.h, price: 0, takenBack: x.takenBack, held: x.held, deleted: x.deleted }));
      else for (const [k, f] of flyingPlan(u.key).entries()) specs.push({ name: `fly:${k}`, pic: showPic(f.n, planet), hoursAgo: f.hoursAgo, price: mockPriceOf(f.n) });
      inside.forEach((x, k) => specs.push({ name: `in:${k}`, pic: castPic(x.n, planet), hoursAgo: x.hoursAgo, price: x.price, ring: x.ring }));
      if (inside.length) {
        specs.push({ name: 'hide:private', pic: castPic(5, planet), hoursAgo: null, price: 0 });
        specs.push({ name: 'hide:takenback', pic: castPic(11, planet), hoursAgo: 120, price: 0, takenBack: true });
        specs.push({ name: 'hide:held', pic: castPic(17, planet), hoursAgo: 130, price: 0, held: true });
      }

      const ringIds: string[][] = [];
      let seq = 0;
      for (const sp of specs) {
        const name = `work:${u.key}:${planet}:${sp.name}`;
        const wid = seedId(name);
        const postedAt = sp.hoursAgo == null ? null : new Date(now.getTime() - sp.hoursAgo * HOUR);
        const mainId = seedId(`${name}:main`);
        const coverId = seedId(`${name}:cover`);
        const addMedia = async (mid: string, rel: string, mediaKind: 'image' | 'audio', mime: string, ext: string) => {
          const fi = fileInfo(publicDir, rel);
          const key = keyOf(id, mid, ext);
          await db.insert(media).values({ id: mid, ownerId: id, kind: mediaKind, mime, bytes: fi.bytes, sha256: fi.sha256, storageKey: key, state: 'ready', meta: {}, test: true })
            .onConflictDoUpdate({ target: media.id, set: { bytes: fi.bytes, sha256: fi.sha256, state: 'ready' } });
          manifest.set(key, { key, source: rel, mime, bytes: fi.bytes, sha256: fi.sha256 });
          result.media++;
        };
        if (kind === 'art') {
          await addMedia(mainId, sp.pic.rel, 'image', 'image/webp', 'webp');
          await addMedia(coverId, sp.pic.rel, 'image', 'image/webp', 'webp');
        } else {
          await addMedia(mainId, SONG_SOURCE, 'audio', 'audio/mpeg', 'mp3');
          await addMedia(coverId, sp.pic.rel, 'image', 'image/webp', 'webp');
        }
        const title = sp.pic.title ?? `${titles[(seq * 7 + u.key.length) % titles.length]}${seq >= titles.length ? ` ${Math.floor(seq / titles.length) + 1}` : ''}`;
        seq++;
        const wrow = {
          id: wid, ownerId: id, kind, title, coverMediaId: coverId, currentVersion: 1, tags: [], categoryId: (oshi[seq % oshi.length] ?? oshi[0])[0],
          postedAt, takenBackAt: sp.takenBack ? now : null, pinned: false, priceYen: sp.price, checkState: sp.held ? 'held' : 'ok', test: true,
          createdAt: new Date(now.getTime() - (sp.hoursAgo ?? 5) * HOUR - 6 * HOUR), deletedAt: sp.deleted ? now : null,
        };
        await db.insert(works).values(wrow).onConflictDoUpdate({ target: works.id, set: { title, postedAt, takenBackAt: wrow.takenBackAt, pinned: wrow.pinned, priceYen: wrow.priceYen, checkState: wrow.checkState, categoryId: wrow.categoryId, createdAt: wrow.createdAt, deletedAt: wrow.deletedAt } });
        const payload = kind === 'song' ? { sec: 30, hl: { start: 3, len: 12 }, lyrics: '' } : {};
        await db.insert(workVersions).values({ workId: wid, version: 1, mediaRefs: [{ role: kind === 'song' ? 'audio' : 'main', mediaId: mainId }, { role: 'cover', mediaId: coverId }], payload, origin: {}, test: true })
          .onConflictDoUpdate({ target: [workVersions.workId, workVersions.version], set: { mediaRefs: [{ role: kind === 'song' ? 'audio' : 'main', mediaId: mainId }, { role: 'cover', mediaId: coverId }], payload } });
        result.works++;
        if (sp.ring !== undefined) (ringIds[sp.ring] ??= []).push(wid);
      }

      // the plaza row: oshi words and the rings (the web mock's folder names and split)
      const rings = ringIds.map((workIds, r) => ({ id: `r${r}`, name: ringNameOf(u.key, r), order: r, workIds })).filter((r) => r.workIds.length);
      const row = { userId: id, planet, oshi: oshi.map(([categoryId, word]) => ({ categoryId, word })), rings, form: null, version: 1, test: true, updatedAt: now };
      await db.insert(plazas).values(row).onConflictDoUpdate({ target: [plazas.userId, plazas.planet], set: { oshi: row.oshi, rings: row.rings, updatedAt: now } });
    }

    // Saturn voices (SATURN-DESIGN Phase 1): a few short fictional voices per member, every genre covered across the cast (the viewer owns none; closed accounts are written too, they must never be shown)
    if (u.key !== 'viewer') await seedVoices(db, u.key, id, now, manifest, result, publicDir);
  }

  // friendships (mutual = two rows): the viewer and VIEWER_FRIENDS, plus mio-sola, mio-haru, and friends among the others (they must not make a stranger a friend of the viewer)
  const pairs: [string, string, number][] = [['mio', 'sola', 15], ['mio', 'haru', 10], ['nagi', 'aoi', 12], ['kana', 'mei', 8], ...VIEWER_FRIENDS.map((f, i): [string, string, number] => ['viewer', f, 30 - i])];
  for (const [a, b, daysAgo] of pairs) {
    const ai = seedId(`user:${a}`);
    const bi = seedId(`user:${b}`);
    const createdAt = new Date(now.getTime() - daysAgo * 24 * HOUR);
    for (const [x, y] of [[ai, bi], [bi, ai]]) {
      await db.insert(friendships).values({ userId: x, friendId: y, status: 'mutual', test: true, createdAt }).onConflictDoUpdate({ target: [friendships.userId, friendships.friendId], set: { status: 'mutual', createdAt } });
      result.friendships++;
    }
  }
  // person oshi: one-direction follows (nobody is told; the followed member has no list of followers)
  for (const [a, b] of OSHI_PAIRS) await db.insert(memberOshi).values({ userId: seedId(`user:${a}`), oshiId: seedId(`user:${b}`), test: true, createdAt: new Date(now.getTime() - 3 * 24 * HOUR) }).onConflictDoNothing();
  // asked but not accepted (one row, 'requested'): pen -> viewer
  await db.insert(friendships).values({ userId: seedId('user:pen'), friendId: seedId('user:viewer'), status: 'requested', test: true, createdAt: now }).onConflictDoNothing();
  // the viewer blocked ban (a former friend)
  await db.insert(blocks).values({ blockerId: seedId('user:viewer'), blockedId: seedId('user:ban'), test: true }).onConflictDoNothing();
  result.manifest = [...manifest.values()];
  return result;
}
