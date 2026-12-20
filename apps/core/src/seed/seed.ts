import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from '../db/db';
import { friendships, media, plazas, users, works, workVersions } from '../db/schema';
import { uuidv5 } from '../ids';
import { INSIDE_COUNT, setSongTitles, castPic, flyingPlan, insidePlan, mockPriceOf, ringNameOf, showPic } from './mockAlign';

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
interface SeedUser {
  key: string;
  name: string;
  color: 'sakura' | 'coral' | 'tamago' | 'wakaba' | 'mint' | 'sky' | 'fuji' | 'ruri' | null;
  birthYear: number | null;
  /** the ダチのみ switch */
  friendsOnly: boolean;
  oshi: { jupiter?: Oshi; mercury?: Oshi };
}
const o = (pairs: Oshi) => pairs;
// the six named users follow the web's mock (apps/web/lib/planet/plazas.ts): ミオ ソラ ハル ミナ ユキ リク
export const SEED_USERS: SeedUser[] = [
  { key: 'mio', name: 'ミオ', color: 'sakura', birthYear: 1998, friendsOnly: false, oshi: {
    jupiter: o([['cat', 'ねこ'], ['illust', '水彩'], ['music', 'ギター'], ['cooking', 'おやつ'], ['travel', '海'], ['photo', '空'], ['fashion', '古着'], ['anime', 'ジブリ']]),
    mercury: o([['music', '弾き語り'], ['kpop', 'K-POP'], ['anime', 'アニソン'], ['game', 'ボカロ'], ['cat', 'ねこうた'], ['travel', '旅うた'], ['illust', 'ジャズ'], ['photo', 'ピアノ']]) } },
  { key: 'sola', name: 'ソラ', color: 'sky', birthYear: 2010, friendsOnly: true, oshi: {
    jupiter: o([['game', 'ドット絵'], ['anime', 'ロボ'], ['sports', 'サッカー'], ['photo', '星空'], ['kpop', 'ダンス'], ['ramen', 'ラーメン'], ['travel', '電車'], ['music', 'EDM']]),
    mercury: o([['game', 'ゲーム曲'], ['anime', 'アニソン'], ['sports', '応援歌'], ['music', 'EDM'], ['kpop', 'K-POP'], ['photo', 'ローファイ'], ['ramen', '鼻うた'], ['travel', 'シティポップ']]) } },
  { key: 'haru', name: 'ハル', color: 'fuji', birthYear: 1996, friendsOnly: false, oshi: {
    jupiter: o([['kpop', 'K-Pop'], ['fashion', 'メイク'], ['photo', 'カフェ'], ['illust', '推し絵'], ['music', 'ライブ'], ['cooking', 'パン'], ['cat', 'うさぎ'], ['travel', '韓国']]),
    mercury: o([['kpop', 'K-POP'], ['music', '歌い手'], ['fashion', 'シティポップ'], ['illust', 'ボカロ'], ['photo', 'カフェ曲'], ['cooking', 'ジャズ'], ['cat', 'ゆるうた'], ['travel', '洋楽']]) } },
  { key: 'mina', name: 'ミナ', color: 'tamago', birthYear: 1995, friendsOnly: false, oshi: {
    jupiter: o([['anime', 'まんが'], ['illust', 'ちびキャラ'], ['cat', 'ねこ'], ['game', 'RPG'], ['cooking', 'スイーツ'], ['music', 'ボカロ'], ['photo', 'お花'], ['ramen', 'つけ麺']]),
    mercury: o([['anime', 'アニソン'], ['music', 'ボカロ'], ['illust', '歌い手'], ['game', 'ゲーム曲'], ['cat', '童謡'], ['cooking', 'ジャズ'], ['photo', 'クラシック'], ['ramen', '演歌']]) } },
  // a "young" ダチのみ plaza (data only: the under-15 rule is stored, there is no age UI in M1); Jupiter only
  { key: 'yuki', name: 'ユキ', color: 'mint', birthYear: 2016, friendsOnly: true, oshi: {
    jupiter: o([['cat', 'ねこ'], ['game', 'パズル'], ['anime', '魔法少女'], ['illust', 'らくがき'], ['sports', 'バスケ'], ['music', 'ピアノ'], ['cooking', 'おにぎり'], ['travel', '雪']]) } },
  { key: 'riku', name: 'リク', color: 'coral', birthYear: 1999, friendsOnly: false, oshi: {
    jupiter: o([['sports', 'スケボー'], ['photo', '夕やけ'], ['game', 'レトロ'], ['music', 'ロック'], ['ramen', '豚骨'], ['travel', '山'], ['anime', 'メカ'], ['illust', 'ペン画']]) } },
  // the test viewer: signs in with dev auth (or is linked to a real old test account by link-old-user)
  { key: 'viewer', name: 'テスト・ミツキ', color: 'wakaba', birthYear: 1994, friendsOnly: false, oshi: {} },
];

const ART_TITLES = ['ゆうやけの帰り道', 'ねこのひるね', '水たまりの空', 'まどべの花', 'ひみつの階段', '朝のパン屋さん', 'ほしくずの夜', '雨あがりの駅', 'うみのにおい', '小さなロボット', 'みどりの坂道', 'こもれびの森', 'ふたりの傘', '夏のおわり', '白い猫と月', 'あめ玉の町', 'おひさまの畑', 'しずかな湖', 'ぼくの秘密基地', 'ゆきのひ'];
const SONG_TITLES = ['となりの風', '海ぞいのうた', 'ねむれない夜', '春のあしおと', 'ひかりの階段', 'ゆらゆら', '雨とカフェ', 'きみの帰る場所', '夜行バス', 'ささやかな朝', 'ふたつの影', 'まわり道', 'ほしのこもりうた', '夏のはじまり', '手のひらの月', 'あしたの空へ', 'ことばのない歌', 'しろい息', 'ゆめの続き', '小さな約束'];
const COVERS = ['candy', 'city', 'dawn', 'fire', 'forest', 'moon', 'ocean', 'rain', 'sakura', 'space'];
const SONG_SOURCE = 'dj-demo/mercury-pop.mp3';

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
  /** index of the ring it sits in (inside works only) */
  ring?: number;
}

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
    const values = { id, displayName: u.name, memberColor: u.color, birthYear: u.birthYear, friendsOnly: u.friendsOnly, kind: 'test', status: 'active', test: true, lastSeenAt };
    await db.insert(users).values(values).onConflictDoUpdate({ target: users.id, set: { displayName: u.name, memberColor: u.color, birthYear: u.birthYear, friendsOnly: u.friendsOnly, lastSeenAt, updatedAt: now } });
    result.users++;

    for (const planet of ['jupiter', 'mercury'] as const) {
      const oshi = u.oshi[planet];
      if (!oshi) continue;
      const kind = planet === 'jupiter' ? 'art' : 'song';
      const titles = kind === 'art' ? ART_TITLES : SONG_TITLES;

      // the works of this plaza: flying (younger than 88 h), inside (the web mock's room), and three hidden extras that nobody sees
      const specs: WorkSpec[] = [];
      const inside = insidePlan(u.key, INSIDE_COUNT[u.key] ?? 0);
      for (const [k, f] of flyingPlan(u.key).entries()) specs.push({ name: `fly:${k}`, pic: showPic(f.n, planet), hoursAgo: f.hoursAgo, price: mockPriceOf(f.n) });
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
          createdAt: new Date(now.getTime() - (sp.hoursAgo ?? 5) * HOUR - 6 * HOUR), deletedAt: null,
        };
        await db.insert(works).values(wrow).onConflictDoUpdate({ target: works.id, set: { title, postedAt, takenBackAt: wrow.takenBackAt, pinned: wrow.pinned, priceYen: wrow.priceYen, checkState: wrow.checkState, categoryId: wrow.categoryId, createdAt: wrow.createdAt, deletedAt: null } });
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
  }

  // friendships (mutual = two rows): viewer-mio, viewer-sola (a ダチのみ plaza the viewer may enter), mio-sola, mio-haru
  const pairs: [string, string, number][] = [['viewer', 'mio', 30], ['viewer', 'sola', 20], ['mio', 'sola', 15], ['mio', 'haru', 10]];
  for (const [a, b, daysAgo] of pairs) {
    const ai = seedId(`user:${a}`);
    const bi = seedId(`user:${b}`);
    const createdAt = new Date(now.getTime() - daysAgo * 24 * HOUR);
    for (const [x, y] of [[ai, bi], [bi, ai]]) {
      await db.insert(friendships).values({ userId: x, friendId: y, status: 'mutual', test: true, createdAt }).onConflictDoUpdate({ target: [friendships.userId, friendships.friendId], set: { status: 'mutual', createdAt } });
      result.friendships++;
    }
  }
  result.manifest = [...manifest.values()];
  return result;
}
