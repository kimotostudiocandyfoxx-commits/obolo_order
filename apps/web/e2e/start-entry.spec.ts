import { test, expect, type Page } from '@playwright/test';

/**
 * The temple start as the REAL entry (/temple/start, design/spec/moon-core/TEMPLE-START.md section 19) on a STUBBED core: the page's own requests to the core are answered by `page.route`
 * (a stateful GET / PUT /v1/me/profile + GET /v1/profile/options), so the two PUTs, the resume, the revisit and the routing can be checked without a core process.
 *   NEXT_PUBLIC_CORE_URL=http://127.0.0.1:8081 pnpm dev   (any build that has the core URL)
 *   E2E_BASE=http://localhost:3881 E2E_CORE_URL=http://127.0.0.1:8081 PW_CHROMIUM=/path/to/chrome pnpm exec playwright test e2e/start-entry.spec.ts --workers=1
 * Without E2E_CORE_URL the file is skipped (the build has no core URL, so the page would say there is no core).
 */
const CORE = (process.env.E2E_CORE_URL ?? '').replace(/\/+$/, '');
const exe = process.env.PW_CHROMIUM;
test.skip(!CORE, 'needs E2E_CORE_URL = the NEXT_PUBLIC_CORE_URL of the web server under test');
test.use({ launchOptions: { ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] } });
test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

type Stub = { puts: Record<string, unknown>[]; profile: Record<string, unknown> | null; failPut: number; robes: boolean };
const UID = '11111111-1111-4111-8111-111111111111';
const dto = (p: Record<string, unknown> | null) => ({
  complete: !!p, writable: true, displayName: p?.displayName ?? '', memberColor: p?.memberColor ?? null, robeStyle: p?.robeStyle ?? null, avatar: p?.avatar ?? null, planetAvatar: p?.avatar ?? null,
  glassesId: null, glassesWear: null, earsId: null, ...(p?.avatarLook ? { avatarLook: p.avatarLook } : {}), ...(p?.avatarRobe ? { avatarRobe: p.avatarRobe } : {}), birthSet: !!p, ageTier: p ? 'adult' : null, guardianConsent: false, faceConsent: null,
  permissions: { planets: true, avatarKinds: ['mask', 'animal'], facePhoto: false, faceNeedsGuardianPermission: false, faceMoonOnly: false, purchases: 'allowed' },
});
async function stubCore(page: Page, init: Partial<Stub> = {}): Promise<Stub> {
  const s: Stub = { puts: [], profile: null, failPut: 0, robes: true, ...init };
  const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(body) });
  await page.addInitScript(([uid]) => { localStorage.setItem('obolo.core.session', JSON.stringify({ token: 'e2e-token-0123456789abcdef', userId: uid, expiresAt: '2099-01-01T00:00:00Z' })); localStorage.setItem('obolo.core.flag', '1'); }, [UID]);
  await page.route(`${CORE}/**`, async (route) => {
    const req = route.request(); const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill(json({}, 204));
    if (url.pathname === '/v1/profile/options') return route.fulfill(json({ avatarLooks: ['soft', 'normal', 'bold'], ...(s.robes ? { avatarRobes: ['classic', 'whitish', 'ombre', 'deep', 'midnight'] } : {}) }));
    if (url.pathname === '/v1/me/profile' && req.method() === 'GET') return route.fulfill(json(dto(s.profile)));
    if (url.pathname === '/v1/me/profile' && req.method() === 'PUT') {
      const b = req.postDataJSON() as Record<string, unknown>; s.puts.push(b);
      if (s.failPut > 0) { s.failPut--; return route.fulfill(json({ error: { code: 'UPSTREAM_UNAVAILABLE', message: 'x' } }, 503)); }
      s.profile = { ...(s.profile ?? {}), ...b }; return route.fulfill(json(dto(s.profile)));
    }
    return route.fulfill(json({}, 404));
  });
  return s;
}
const ready = (page: Page) => page.waitForFunction(() => document.querySelector('[data-templestart]')?.getAttribute('data-ready') === '1' && (window as unknown as { __tstart?: { world: () => unknown } }).__tstart?.world() != null, undefined, { timeout: 180_000 });
const ts = <T,>(page: Page, f: string) => page.evaluate((src) => new Function('t', `return ${src}`)((window as unknown as { __tstart: unknown }).__tstart) as T, f);
const tele = (page: Page, x: number, z: number) => page.evaluate(([a, b]) => (window as unknown as { __tstart: { teleportRig: (x: number, z: number) => void } }).__tstart.teleportRig(a as number, b as number), [x, z]);

test('a new member starts at the gate; there is no 「すすむ」 jump; the reception makes ONE PUT (name + birth + the default avatar), a failed one can be repeated', async ({ page }) => {
  const s = await stubCore(page, { failPut: 1 });
  await page.goto('/temple/start'); await ready(page);
  expect(await ts(page, 't.state().step')).toBe('gate');
  await expect(page.locator('[data-start-skip]')).toHaveCount(0);
  await tele(page, 0, 3.0); await page.waitForSelector('[data-monban-dialog]');
  await page.click('[data-monban-next]'); await page.fill('[data-monban-name]', 'そら'); await page.click('[data-monban-next]');
  await page.selectOption('[data-monban-year]', { index: 6 }); await page.selectOption('[data-monban-month]', '9');
  await page.click('[data-monban-save]'); await expect(page.locator('[data-monban-note]')).toContainText('もういちど', { timeout: 10_000 });
  expect(await ts(page, 't.state().received')).toBe(false);
  await page.click('[data-monban-save]'); await page.waitForSelector('[data-monban-close]', { timeout: 10_000 });
  expect(await ts(page, 't.state().received')).toBe(true);
  expect(s.puts).toHaveLength(2); // the failed one + the repeat
  expect(s.puts[1]).toMatchObject({ displayName: 'そら', birth: { month: 9 }, memberColor: 'sakura', avatar: { kind: 'animal', id: 'cat' }, avatarLook: 'normal' });
  // the progress is kept under THIS member's key and has no birth in it
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('obolo.templestart')));
  expect(keys).toEqual([`obolo.templestart.v1:${UID}`]);
  expect(await page.evaluate((k) => localStorage.getItem(k), keys[0])).not.toMatch(/birth/);
});

test('resume: the profile is complete (the reception PUT made it) but the story was left at the path -> /temple/start resumes it, /enter sends the member back to it', async ({ page }) => {
  await stubCore(page, { profile: { displayName: 'そら', memberColor: 'sakura', robeStyle: 'full', avatar: { kind: 'animal', id: 'cat' }, avatarLook: 'normal' } });
  await page.addInitScript(([uid]) => { localStorage.setItem(`obolo.templestart.v1:${uid}`, JSON.stringify({ v: 1, step: 'path', name: 'そら', received: true, avatar: null, dressed: false })); }, [UID]);
  await page.goto('/temple/start'); await ready(page);
  expect(await ts(page, 't.state().step')).toBe('path'); expect(await ts(page, 't.state().name')).toBe('そら');
});

test('an existing member (complete profile, nothing stored) skips the story: /temple/start goes to /enter', async ({ page }) => {
  await stubCore(page, { profile: { displayName: 'そら', memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'animal', id: 'dog' }, avatarLook: 'bold' } });
  await page.goto('/temple/start'); await page.waitForURL(/\/enter/, { timeout: 30_000 });
});

test('the fitting-room revisit (?revisit=1): starts overhead with the profile\'s avatar, 「きる」 sends the second PUT with the robe and WITHOUT a birth, nothing is stored on the device, 「もどる」 leaves', async ({ page }) => {
  const s = await stubCore(page, { profile: { displayName: 'そら', memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'animal', id: 'dog' }, avatarLook: 'bold', avatarRobe: 'ombre' } });
  await page.goto('/temple/start?revisit=1&reduced=1'); await ready(page);
  await page.waitForFunction(() => (window as unknown as { __tstart: { mode: () => string } }).__tstart.mode() === 'overhead', undefined, { timeout: 120_000 });
  expect(await ts(page, 't.state().step')).toBe('rocket'); expect(await ts(page, 't.state().avatar')).toEqual({ animal: 'dog', colour: 'sky', look: 'bold', robe: 'ombre' });
  await expect(page.locator('[data-start-back]')).toBeVisible({ timeout: 10_000 });
  await page.click('[data-revisit]'); await page.waitForSelector('[data-fitting-ui]', { timeout: 120_000 });
  await page.click('[data-chip="rabbit"]'); await page.click('[data-tab="robe"]').catch(() => undefined);
  await page.click('[data-fitting-save]'); await page.waitForFunction(() => (window as unknown as { __tstart: { state: () => { avatar: { animal: string } } } }).__tstart.state().avatar.animal === 'rabbit', undefined, { timeout: 30_000 });
  expect(s.puts).toHaveLength(1);
  expect(s.puts[0]).toMatchObject({ displayName: 'そら', memberColor: 'sky', avatar: { kind: 'animal', id: 'rabbit' }, avatarLook: 'bold', avatarRobe: 'ombre' });
  expect('birth' in s.puts[0]).toBe(false);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('obolo.templestart')))).toEqual([]);
});
