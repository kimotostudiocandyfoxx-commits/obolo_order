import { buildApp } from '../src/app';
import { FakeMediaBackend } from '../src/media/backend';
import { moneyConfigOf, moneyCtx, type MoneyConfig } from '../src/money/context';
import type { MoneyCtx } from '../src/money/mana';
import { createHash } from 'node:crypto';
import { makeDb, testConfig, idOf } from './setup';
import { users } from '../src/db/schema';
import { loadConfig, type CoreConfig } from '../src/config';

export { idOf };

/** a core-test server on a fresh PGlite with a movable clock, a fake object store and builders (separate from setup.ts so chat tests are untouched) */
export async function makeMoneyWorld(o: { env?: Record<string, string>; start?: string } = {}) {
  const h = await makeDb();
  let now = new Date(o.start ?? '2026-12-20T12:00:00Z');
  const clock = () => now;
  const cfg: CoreConfig = testConfig(o.env);
  const backend = new FakeMediaBackend();
  const app = buildApp({ cfg, db: h.db, ping: async () => void (await h.pg.query('SELECT 1')), bridge: null, clock, mediaBackend: backend });
  await app.ready();
  const money: MoneyConfig = moneyConfigOf(cfg);
  const w = {
    ...h, app, cfg, money, backend, clock,
    ctx: (): MoneyCtx => moneyCtx(money, now),
    setNow: (iso: string | number | Date) => void (now = new Date(iso)),
    advance: (ms: number) => void (now = new Date(now.getTime() + ms)),
    async user(name: string) {
      const id = idOf(name);
      await h.db.insert(users).values({ id, displayName: name, kind: 'test', test: true }).onConflictDoNothing();
      return id;
    },
    req: (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, as?: string, payload?: unknown, headers: Record<string, string> = {}) =>
      app.inject({ method, url, ...(payload !== undefined ? { payload: payload as object } : {}), headers: { ...(as ? { 'x-dev-user': as } : {}), ...headers } }),
    async close() {
      await app.close();
      await h.pg.close();
    },
  };
  return w;
}
export type MoneyWorld = Awaited<ReturnType<typeof makeMoneyWorld>>;

export const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
export { loadConfig };
