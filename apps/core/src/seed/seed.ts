import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from '../db/db';
import { friendships, media, plazas, users, works, workVersions } from '../db/schema';
import { uuidv5 } from '../ids';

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
  lock: 'open' | 'friends';
  oshi: { jupiter?: Oshi; mercury?: Oshi };
  works: number; // per planet, 12-20
}
const o = (pairs: Oshi) => pairs;
// the six named users follow the web's mock (apps/web/lib/planet/plazas.ts): ミオ ソラ ハル ミナ ユキ リク
export const SEED_USERS: SeedUser[] = [
  { key: 'mio', name: 'ミオ', color: 'sakura', birthYear: 1998, lock: 'open', works: 20, oshi: {
    jupiter: o([['cat', 'ねこ'], ['illust', '水彩'], ['music', 'ギター'], ['cooking', 'おやつ'], ['travel', '海'], ['photo', '空'], ['fashion', '古着'], ['anime', 'ジブリ']]),
    mercury: o([['music', '弾き語り'], ['kpop', 'K-POP'], ['anime', 'アニソン'], ['game', 'ボカロ'], ['cat', 'ねこうた'], ['travel', '旅うた'], ['illust', 'ジャズ'], ['photo', 'ピアノ']]) } },
  { key: 'sola', name: 'ソラ', color: 'sky', birthYear: 2010, lock: 'friends', works: 14, oshi: {
    jupiter: o([['game', 'ドット絵'], ['anime', 'ロボ'], ['sports', 'サッカー'], ['photo', '星空'], ['kpop', 'ダンス'], ['ramen', 'ラーメン'], ['travel', '電車'], ['music', 'EDM']]),
    mercury: o([['game', 'ゲーム曲'], ['anime', 'アニソン'], ['sports', '応援歌'], ['music', 'EDM'], ['kpop', 'K-POP'], ['photo', 'ローファイ'], ['ramen', '鼻うた'], ['travel', 'シティポップ']]) } },
  { key: 'haru', name: 'ハル', color: 'fuji', birthYear: 1996, lock: 'open', works: 18, oshi: {
    jupiter: o([['kpop', 'K-Pop'], ['fashion', 'メイク'], ['photo', 'カフェ'], ['illust', '推し絵'], ['music', 'ライブ'], ['cooking', 'パン'], ['cat', 'うさぎ'], ['travel', '韓国']]),
    mercury: o([['kpop', 'K-POP'], ['music', '歌い手'], ['fashion', 'シティポップ'], ['illust', 'ボカロ'], ['photo', 'カフェ曲'], ['cooking', 'ジャズ'], ['cat', 'ゆるうた'], ['travel', '洋楽']]) } },
  { key: 'mina', name: 'ミナ', color: 'tamago', birthYear: 1995, lock: 'open', works: 12, oshi: {
    jupiter: o([['anime', 'まんが'], ['illust', 'ちびキャラ'], ['cat', 'ねこ'], ['game', 'RPG'], ['cooking', 'スイーツ'], ['music', 'ボカロ'], ['photo', 'お花'], ['ramen', 'つけ麺']]),
    mercury: o([['anime', 'アニソン'], ['music', 'ボカロ'], ['illust', '歌い手'], ['game', 'ゲーム曲'], ['cat', '童謡'], ['cooking', 'ジャズ'], ['photo', 'クラシック'], ['ramen', '演歌']]) } },
  // a "young" locked plaza (data only: the under-15 rule is stored, there is no age UI in M1); Jupiter only
  { key: 'yuki', name: 'ユキ', color: 'mint', birthYear: 2016, lock: 'friends', works: 12, oshi: {
    jupiter: o([['cat', 'ねこ'], ['game', 'パズル'], ['anime', '魔法少女'], ['illust', 'らくがき'], ['sports', 'バスケ'], ['music', 'ピアノ'], ['cooking', 'おにぎり'], ['travel', '雪']]) } },
  { key: 'riku', name: 'リク', color: 'coral', birthYear: 1999, lock: 'open', works: 16, oshi: {
    jupiter: o([['sports', 'スケボー'], ['photo', '夕やけ'], ['game', 'レトロ'], ['music', 'ロック'], ['ramen', '豚骨'], ['travel', '山'], ['anime', 'メカ'], ['illust', 'ペン画']]) } },
  // the test viewer: signs in with dev auth (or is linked to a real old test account by link-old-user)
  { key: 'viewer', name: 'テスト・ミツキ', color: 'wakaba', birthYear: 1994, lock: 'open', works: 0, oshi: {} },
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

/** seeds users, friendships, plazas, media rows and works. `publicDir` = apps/web/public (to read sizes and hashes), or null. */
export async function seedTest(db: Db, o: { now?: Date; publicDir?: string | null } = {}): Promise<SeedResult> {
  const now = o.now ?? new Date();
  const publicDir = o.publicDir ?? null;
  const HOUR = 3600_000;
  const manifest = new Map<string, SeedMediaFile>();
  const result: SeedResult = { users: 0, works: 0, media: 0, friendships: 0, manifest: [] };

  for (const u of SEED_USERS) {
    const id = seedId(`user:${u.key}`);
    const values = { id, displayName: u.name, memberColor: u.color, birthYear: u.birthYear, plazaLock: u.lock, kind: 'test', status: 'active', test: true, lastSeenAt: u.key === 'mio' || u.key === 'haru' || u.key === 'yuki' ? now : null };
    await db.insert(users).values(values).onConflictDoUpdate({ target: users.id, set: { displayName: u.name, memberColor: u.color, birthYear: u.birthYear, plazaLock: u.lock, lastSeenAt: values.lastSeenAt, updatedAt: now } });
    result.users++;

    for (const planet of ['jupiter', 'mercury'] as const) {
      const oshi = u.oshi[planet];
      if (oshi) {
        const row = { userId: id, planet, oshi: oshi.map(([categoryId, word]) => ({ categoryId, word })), rings: [], form: null, version: 1, test: true, updatedAt: now };
        await db.insert(plazas).values(row).onConflictDoUpdate({ target: [plazas.userId, plazas.planet], set: { oshi: row.oshi, updatedAt: now } });
      }
      if (!u.works || !oshi) continue;
      const kind = planet === 'jupiter' ? 'art' : 'song';
      const titles = kind === 'art' ? ART_TITLES : SONG_TITLES;
      const n = u.works;
      for (let i = 0; i < n; i++) {
        const name = `work:${u.key}:${planet}:${i}`;
        const wid = seedId(name);
        // times: three flying (1 h, 20 h, 70 h), the first user's boundary work 87.5 h, then inside spread over the last 40 days;
        // extras: one private, one taken back, one held by the check (never shown to others)
        let postedHoursAgo: number | null;
        let takenBack = false;
        let held = false;
        if (i === 0) postedHoursAgo = 1;
        else if (i === 1) postedHoursAgo = 20;
        else if (i === 2) postedHoursAgo = 70;
        else if (i === 3 && u.key === 'mio') postedHoursAgo = 87.5;
        else if (i === n - 1) postedHoursAgo = null; // private (Bluena)
        else if (i === n - 2) { postedHoursAgo = 120; takenBack = true; }
        else if (i === n - 3 && n >= 14) { postedHoursAgo = 130; held = true; }
        else postedHoursAgo = 92 + (i - 3) * 41;
        const postedAt = postedHoursAgo == null ? null : new Date(now.getTime() - postedHoursAgo * HOUR);

        const coverName = COVERS[(i + u.key.length) % COVERS.length];
        const imgRel = `art/cover-${coverName}.jpg`;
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
          await addMedia(mainId, imgRel, 'image', 'image/jpeg', 'jpg');
          await addMedia(coverId, imgRel, 'image', 'image/jpeg', 'jpg');
        } else {
          await addMedia(mainId, SONG_SOURCE, 'audio', 'audio/mpeg', 'mp3');
          await addMedia(coverId, imgRel, 'image', 'image/jpeg', 'jpg');
        }
        const title = `${titles[(i * 7 + u.key.length) % titles.length]}${i >= titles.length ? ` ${Math.floor(i / titles.length) + 1}` : ''}`;
        const wrow = {
          id: wid, ownerId: id, kind, title, coverMediaId: coverId, currentVersion: 1, tags: [], categoryId: (oshi[i % oshi.length] ?? oshi[0])[0],
          postedAt, takenBackAt: takenBack ? now : null, pinned: i === 4 && u.key !== 'yuki', priceYen: i % 9 === 5 ? 8 : 0, checkState: held ? 'held' : 'ok', test: true, createdAt: new Date(now.getTime() - (postedHoursAgo ?? 5) * HOUR - 3 * HOUR), deletedAt: null,
        };
        await db.insert(works).values(wrow).onConflictDoUpdate({ target: works.id, set: { title, postedAt, takenBackAt: wrow.takenBackAt, pinned: wrow.pinned, priceYen: wrow.priceYen, checkState: wrow.checkState, categoryId: wrow.categoryId, deletedAt: null } });
        const payload = kind === 'song' ? { sec: 30, hl: { start: 3, len: 12 }, lyrics: '' } : {};
        await db.insert(workVersions).values({ workId: wid, version: 1, mediaRefs: [{ role: kind === 'song' ? 'audio' : 'main', mediaId: mainId }, { role: 'cover', mediaId: coverId }], payload, origin: {}, test: true })
          .onConflictDoUpdate({ target: [workVersions.workId, workVersions.version], set: { mediaRefs: [{ role: kind === 'song' ? 'audio' : 'main', mediaId: mainId }, { role: 'cover', mediaId: coverId }], payload } });
        result.works++;
      }
    }
  }

  // friendships (mutual = two rows): viewer-mio, viewer-sola (a locked plaza the viewer may enter), mio-sola, mio-haru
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
