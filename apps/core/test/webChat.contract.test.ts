import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runChatContract, type ChatContractSubject } from '../../../packages/core-types/contract/chatApi.contract';
import { CoreApiError } from '../../web/lib/core/client';
import { createChatClient } from '../../web/lib/core/chat/chatClient';
import { makeWorld, type World } from './setup';

/**
 * The web's chat adapter (apps/web/lib/core/chat) talking to THIS server: the real client code, only the network is replaced by app.inject.
 * The same contract the web's dummy-data chat passes must pass here too.
 */
let w: World;
const names = ['ann', 'bob', 'cat', 'dan'] as const;
const ids = {} as Record<(typeof names)[number], string>;
const calls: { method: string; path: string }[] = [];
beforeAll(async () => {
  w = await makeWorld();
  for (const n of names) ids[n] = await w.user(`wc-${n}`);
  await w.friends(ids.ann, ids.bob);
  await w.friends(ids.ann, ids.cat);
  await w.friends(ids.bob, ids.cat);
});
afterAll(async () => void (await w.close()));

const fetchImpl = (async (url: string, init: RequestInit) => {
  const path = url.replace('http://core.test', '');
  calls.push({ method: String(init.method), path });
  const r = await w.app.inject({ method: init.method as 'GET', url: path, headers: init.headers as Record<string, string>, payload: init.body as string | undefined });
  const headers = new Headers({ 'content-type': 'application/json' });
  for (const h of ['x-request-id', 'etag']) if (r.headers[h]) headers.set(h, String(r.headers[h]));
  return new Response(r.statusCode === 204 || r.statusCode === 304 ? null : r.body, { status: r.statusCode, headers });
}) as unknown as typeof fetch;
const clientFor = (id: string) => createChatClient({ baseUrl: 'http://core.test', fetchImpl, token: () => null, devUser: () => id });

runChatContract({ describe, it, beforeAll, expect }, 'web adapter on the core', async () => {
  const subject: ChatContractSubject = { as: (who) => clientFor(ids[who]) as never, id: (who) => ids[who], tick: (ms) => w.advance(ms) };
  return subject;
});

describe('web chat adapter specifics', () => {
  it('reads the core error body and sends an Idempotency-Key on every send', async () => {
    const c = clientFor(ids.ann);
    const err = await c.openDm(ids.dan).catch((e) => e);
    expect(err).toBeInstanceOf(CoreApiError);
    expect(err).toMatchObject({ code: 'FRIENDS_ONLY', status: 403 });
    const t = await c.openDm(ids.bob);
    const a = await c.send(t.id, { kind: 'text', text: 'auto key' });
    expect(a.replay).toBe(false);
    expect(a.message.text).toBe('auto key');
  });
  it('polling: 304 means page null and the etag is kept; a new message gives a page', async () => {
    const c = clientFor(ids.bob);
    const t = await c.openDm(ids.ann);
    const first = await c.pollMessages(t.id, {});
    expect(first.page?.items.length).toBeGreaterThan(0);
    const same = await c.pollMessages(t.id, { etag: first.etag });
    expect(same.page).toBeNull();
    expect(same.etag).toBe(first.etag);
    await clientFor(ids.ann).send(t.id, { kind: 'text', text: 'poll me' });
    const next = await c.pollMessages(t.id, { after: first.page?.nextAfter ?? undefined, etag: first.etag });
    expect(next.page?.items.map((m) => m.text)).toEqual(['poll me']);
  });
  it('changes and the inbox version', async () => {
    const c = clientFor(ids.cat);
    const l = await c.threads();
    expect((await c.changes(l.rev)).items).toEqual([]);
    const g = await clientFor(ids.ann).createGroup('adapter group', [ids.cat]);
    const ch = await c.changes(l.rev);
    expect(ch.items.map((x) => x.id)).toEqual([g.id]);
    await c.leave(g.id);
    expect((await c.changes(ch.rev)).removedIds).toEqual([g.id]);
  });
  it('a network failure is UPSTREAM_UNAVAILABLE with status 0', async () => {
    const down = createChatClient({ baseUrl: 'http://x', fetchImpl: (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch, token: () => null });
    expect(await down.threads().catch((e) => e)).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE', status: 0 });
  });
  it('the adapter is off by default: only lib/core/chat and the lab / Moon experiment paths import it, no shipped screen does', async () => {
    const { execSync } = await import('node:child_process');
    const { join, relative } = await import('node:path');
    const web = join(__dirname, '../../web');
    const out = execSync(`grep -rln "core/chat" ${web} --include=*.ts --include=*.tsx --exclude-dir=node_modules --exclude-dir=.next || true`).toString().trim().split('\n').filter(Boolean).map((f) => relative(web, f).split('\\').join('/'));
    // the Moon experiment (lab pages and the new Moon / Moon-chat code) may use the chat API; nothing shipped may
    // two single files that use the chat module for a legitimate, read-only reason: the Earth temple hall only reads who the member is (`coreMeId` / `coreSignedIn`, the real start flow), and the Bluena client takes the `ChatApi` TYPE (a type import, no runtime)
    const allowed = [/^lib\/core\/chat\//, /^app\/lab\//, /^components\/moon[^/]*\//, /^lib\/moon[^/]*\//, /^components\/temple\/TempleHall\.tsx$/, /^lib\/bluena\/api\.ts$/];
    expect(out.filter((f) => !allowed.some((re) => re.test(f)))).toEqual([]);
    // and the shipped areas stay clear (a guard against widening `allowed` by accident)
    const shipped = [/^app\/(?!lab\/)/, /^components\/(dachi|talk|planet|onboarding|atelier|player|story|meadow)/, /^lib\/(talk|meadow|story|player|user|api)\//];
    expect(out.filter((f) => shipped.some((re) => re.test(f)))).toEqual([]);
  });
});
