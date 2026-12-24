import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { buildApp } from '../src/app';
import type { OldApiBridge } from '../src/auth/bridge';
import type { MailSender } from '../src/auth/mail';
import { loadConfig, type CoreConfig } from '../src/config';
import { migrate } from '../src/db/migrate';
import type { Db } from '../src/db/db';
import * as schema from '../src/db/schema';
import { uuidv5 } from '../src/ids';

/** an in-process Postgres (PGlite) with every migration applied: tests never touch a real or cloud database */
export async function makeDb() {
  const pg = new PGlite();
  const sql = {
    exec: (t: string) => pg.exec(t),
    query: async <T = Record<string, unknown>>(t: string, p?: unknown[]) => ({ rows: (await pg.query<T>(t, p)).rows }),
  };
  await migrate(sql);
  return { pg, sql, db: drizzle(pg, { schema }) as unknown as Db };
}

export const testConfig = (o: Record<string, string> = {}): CoreConfig =>
  loadConfig({ CORE_ENV: 'test', CORE_DEV_AUTH: 'on', DATABASE_URL: 'unused', LOG_LEVEL: 'silent', MEDIA_PUBLIC_BASE: 'https://media.test', MONTHLY_MANA_TENTHS: '880', SETTLE_FEE_BPS: '0', AVATAR_MAX_MANA: '80', AVATAR_FIGURE_MAX_MANA: '12', ...o });

const NS = '6f1c6a52-0b0e-4b64-9a53-3a5a6a1d0c01';
export const idOf = (name: string): string => uuidv5(name, NS);

export type World = Awaited<ReturnType<typeof makeWorld>>;

/** a server on a fresh database with a movable clock and small builders for users, friendships and works */
export async function makeWorld(o: { bridge?: OldApiBridge | null; cfg?: CoreConfig; start?: string; mail?: MailSender; backend?: import('../src/media/backend').MediaBackend; generator?: import('../src/figure/types').FigureGenerator | null; head3d?: Pick<import('../src/app').AppDeps, 'head3dModeller' | 'head3dDeriver' | 'head3dOps' | 'robeRepainter' | 'robeOps'> } = {}) {
  const h = await makeDb();
  let now = new Date(o.start ?? '2026-12-20T12:00:00Z');
  const clock = () => now;
  const app = buildApp({ cfg: o.cfg ?? testConfig(), db: h.db, ping: async () => void (await h.pg.query('SELECT 1')), bridge: o.bridge ?? null, clock, ...(o.mail ? { mailSender: o.mail } : {}), ...(o.backend ? { mediaBackend: o.backend } : {}), ...(o.generator !== undefined ? { figureGenerator: o.generator } : {}), ...(o.head3d ?? {}) });
  await app.ready();
  const w = {
    ...h,
    app,
    clock,
    setNow: (iso: string | number) => void (now = new Date(iso)),
    advance: (ms: number) => void (now = new Date(now.getTime() + ms)),
    async user(name: string, x: Partial<typeof schema.users.$inferInsert> = {}) {
      const id = idOf(name);
      const kind = x.kind ?? 'test';
      await h.db.insert(schema.users).values({ id, displayName: name, kind, test: kind === 'test', ...x }).onConflictDoNothing();
      return id;
    },
    async friends(a: string, b: string, at?: string) {
      const createdAt = at ? new Date(at) : new Date();
      await h.db.insert(schema.friendships).values([
        { userId: a, friendId: b, status: 'mutual', test: true, createdAt },
        { userId: b, friendId: a, status: 'mutual', test: true, createdAt },
      ]);
    },
    async block(blocker: string, blocked: string) {
      await h.db.insert(schema.blocks).values({ blockerId: blocker, blockedId: blocked, test: true });
    },
    async media(ownerId: string, name: string, kind: 'image' | 'audio' = 'image') {
      const id = idOf(`media:${name}`);
      await h.db.insert(schema.media).values({ id, ownerId, kind, mime: kind === 'image' ? 'image/webp' : 'audio/mp4', bytes: 1000, sha256: 'x'.repeat(64), storageKey: `m/${ownerId.slice(0, 2)}/${ownerId}/${id}.${kind === 'image' ? 'webp' : 'm4a'}`, state: 'ready', test: true });
      return id;
    },
    /** a work with media; `postedHoursAgo` null = private */
    async work(ownerId: string, name: string, x: { kind?: 'art' | 'song'; postedHoursAgo?: number | null; pinned?: boolean; price?: number; check?: 'ok' | 'held'; takenBack?: boolean; deleted?: boolean } = {}) {
      const kind = x.kind ?? 'art';
      const id = idOf(`work:${name}`);
      const main = await w.media(ownerId, `${name}:main`, kind === 'song' ? 'audio' : 'image');
      const cover = await w.media(ownerId, `${name}:cover`);
      const postedAt = x.postedHoursAgo == null ? null : new Date(now.getTime() - x.postedHoursAgo * 3600_000);
      await h.db.insert(schema.works).values({
        id, ownerId, kind, title: name, coverMediaId: cover, postedAt, pinned: x.pinned ?? false, priceYen: x.price ?? 0, checkState: x.check ?? 'ok',
        takenBackAt: x.takenBack ? now : null, deletedAt: x.deleted ? now : null, test: true, createdAt: new Date(now.getTime() - 200 * 3600_000),
      });
      await h.db.insert(schema.workVersions).values({
        workId: id, version: 1, test: true,
        mediaRefs: [{ role: kind === 'song' ? 'audio' : 'main', mediaId: main }, { role: 'cover', mediaId: cover }],
        payload: kind === 'song' ? { sec: 30, hl: { start: 5, len: 12 }, lyrics: 'la la' } : {},
      });
      return id;
    },
    get: (url: string, as?: string, headers: Record<string, string> = {}) => app.inject({ method: 'GET', url, headers: { ...(as ? { 'x-dev-user': as } : {}), ...headers } }),
    send: (method: 'PUT' | 'PATCH' | 'POST', url: string, as: string, payload: unknown, headers: Record<string, string> = {}) =>
      app.inject({ method, url, payload: payload as object, headers: { 'x-dev-user': as, ...headers } }),
    async close() {
      await app.close();
      await h.pg.close();
    },
  };
  return w;
}
