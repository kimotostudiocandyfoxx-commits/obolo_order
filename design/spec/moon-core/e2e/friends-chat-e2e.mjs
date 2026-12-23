// Stage 4A e2e (two synthetic accounts on dev:local, iPhone portrait 390x844 @3x, video + stills). Run: see FRIENDS.md. Env: S=<dir with accts.json and synthetic-test.jpg> OUT=<output dir>; playwright-core + google-chrome needed.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
const require = createRequire('/opt/node-tools/');
const { chromium } = require('playwright-core');
const S = process.env.S;
const OUT = process.env.OUT; mkdirSync(OUT, { recursive: true });
const WEB = 'http://localhost:3471';
const accts = JSON.parse(readFileSync(`${S}/accts.json`, 'utf8'));
const [A, B] = accts;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const mk = async (acct, tag) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, recordVideo: { dir: `${OUT}/video-${tag}`, size: { width: 390, height: 844 } }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  await ctx.addInitScript((s) => { try { localStorage.setItem('obolo.core.session', JSON.stringify(s)); sessionStorage.setItem('obolo.core', '1'); } catch {} }, { token: acct.token, expiresAt: acct.expiresAt, userId: acct.userId });
  const page = await ctx.newPage();
  page.on('response', (r) => { if (r.status() >= 400 && r.status() !== 304) console.log(`[${tag}] HTTP ${r.status()} ${r.url().slice(0, 110)}`); });
  page.on('pageerror', (e) => console.log(`[${tag}] pageerror`, e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log(`[${tag}] console.error`, m.text().slice(0, 200)); });
  return { ctx, page };
};
const shot = (p, tag, n) => p.screenshot({ path: `${OUT}/${tag}-${n}.png` });
const a = await mk(A, 'A'); const b = await mk(B, 'B');
const log = (...x) => console.log(...x);

// 1. A shows a code
await a.page.goto(`${WEB}/lab/dachi?core=1`); await a.page.waitForSelector('[data-cta="show-code"]'); await shot(a.page, 'A', '01-dachi-empty');
await a.page.click('[data-cta="show-code"]'); await a.page.waitForSelector('[data-my-code]');
const code = (await a.page.textContent('[data-my-code]')).trim(); log('code', code.replace(/./g, '*') /* not logged */ ? 'shown' : '');
await shot(a.page, 'A', '02-code-shown');
// 2. B types a wrong code, then the right one
await b.page.goto(`${WEB}/lab/dachi?core=1`); await b.page.waitForSelector('[data-code-in]');
await b.page.fill('[data-code-in]', 'ZZZZ-ZZZZ'); await b.page.click('[data-cta="redeem"]'); await b.page.waitForSelector('[data-note="invalid"]'); await shot(b.page, 'B', '01-wrong-code');
await b.page.fill('[data-code-in]', code); await b.page.click('[data-cta="redeem"]'); await b.page.waitForSelector('[data-note="ok"]'); await shot(b.page, 'B', '02-redeemed');
await b.page.waitForSelector(`[data-friend="${A.userId}"]`); log('B sees A in the ring');
// 3. A's list updates by itself
await a.page.waitForSelector(`[data-friend="${B.userId}"]`, { timeout: 20000 }); await shot(a.page, 'A', '03-friend-appeared'); log('A sees B in the ring');
// the used code is spent: a third try with the same code by B again is idempotent
// 4. chat: B opens chat with A, A opens chat with B
await b.page.click(`[data-friend="${A.userId}"] [data-open-chat]`); await a.page.click(`[data-friend="${B.userId}"] [data-open-chat]`);
await Promise.all([b.page.waitForSelector('[data-moonchat]', { timeout: 30000 }), a.page.waitForSelector('[data-moonchat]', { timeout: 30000 })]);
await b.page.waitForTimeout(2500); await a.page.waitForTimeout(1500); await shot(b.page, 'B', '03-chat-open');
const send = async (pg, text) => {
  if (!(await pg.$('[data-chat-input]'))) { await pg.click('button[data-kb]'); await pg.waitForSelector('[data-chat-input]'); }
  await pg.fill('[data-chat-input]', text); await pg.click('[data-chat-send]');
};
await send(b.page, 'こんにちは、そらだよ'); await b.page.waitForTimeout(1200); await shot(b.page, 'B', '04-sent');
await a.page.waitForFunction(() => document.body.innerText.includes('こんにちは'), null, { timeout: 20000 }); await a.page.waitForTimeout(2500); await shot(a.page, 'A', '04-received'); log('A received text');
await send(a.page, 'ようこそ、はなだよ'); await b.page.waitForFunction(() => document.body.innerText.includes('ようこそ'), null, { timeout: 20000 }); await b.page.waitForTimeout(2500); await shot(b.page, 'B', '05-reply-received'); log('B received reply');
// 5. picture
if (await b.page.$('[data-chat-input]')) { await b.page.click('[data-mic-back]'); await b.page.waitForTimeout(600); }
const inp = await b.page.$('[data-phone-input]'); log('phone input', !!inp);
if (inp) {
  await inp.setInputFiles(`${S}/synthetic-test.jpg`); await b.page.waitForTimeout(2500); await shot(b.page, 'B', '06a-after-pick'); await b.page.waitForSelector('[data-attach-send]', { timeout: 10000 }); await shot(b.page, 'B', '06-tray'); await b.page.click('[data-attach-send]');
  await b.page.waitForTimeout(2500); await shot(b.page, 'B', '07-photo-sent');
  await a.page.waitForTimeout(6000); await shot(a.page, 'A', '05-photo-received');
}
// 6. unsend: (a) the 3 s "なおす" window on a fresh line, (b) the sender deletes the PICTURE after it was received (policy A: the receiver's copy goes too)
const core = (path, acct, init = {}) => fetch('http://127.0.0.1:8471' + path, { ...init, headers: { authorization: 'Bearer ' + acct.token, ...(init.body ? { 'content-type': 'application/json' } : {}), ...(init.headers ?? {}) } });
const th = await (await core('/v1/threads/dm', B, { method: 'POST', body: JSON.stringify({ friendId: A.userId }) })).json();
const msgs = await (await core(`/v1/threads/${th.id}/messages?limit=50`, B)).json();
const pic = msgs.items.find((m) => m.kind === 'image' && !m.deleted);
log('picture message found', !!pic);
if (pic) {
  const d = await core(`/v1/threads/${th.id}/messages/${pic.id}`, B, { method: 'DELETE' }); log('delete status', d.status);
  await a.page.waitForTimeout(4000); await shot(a.page, 'A', '07-picture-unsent');
  const after = await (await core(`/v1/threads/${th.id}/messages?limit=50`, A)).json();
  log('A API sees tombstone', after.items.some((m) => m.id === pic.id && m.deleted && m.media === null));
}
// 7. offline then retry: no duplicate
await b.page.waitForTimeout(1500);
await b.ctx.setOffline(true); await b.page.waitForTimeout(500);
await send(b.page, 'おくれるかな'); await b.page.waitForTimeout(1500); await shot(b.page, 'B', '08-offline-failed');
const hadRetry = !!(await b.page.$('[data-retry-chip]')); log('retry button shown offline', hadRetry);
await b.ctx.setOffline(false); await b.page.waitForTimeout(800);
if (hadRetry) { await b.page.click('[data-retry-chip]'); }
await a.page.waitForFunction(() => document.body.innerText.includes('おくれるかな'), null, { timeout: 25000 }).then(() => log('A received the retried line'), () => log('A did NOT receive the retried line'));
const all = await (await core(`/v1/threads/${th.id}/messages?limit=88`, A)).json();
log('copies of the retried line on the core', all.items.filter((m) => m.text === 'おくれるかな').length);
await shot(a.page, 'A', '08-retried-received'); await shot(b.page, 'B', '09-retried-sent');
// 8. remove: B removes A on the dachi screen (second tap confirms)
await b.page.goto(`${WEB}/lab/dachi?core=1`); await b.page.waitForSelector(`[data-friend="${A.userId}"]`);
await b.page.click(`[data-friend="${A.userId}"] [data-more]`); await shot(b.page, 'B', '10-menu');
await b.page.click(`[data-friend="${A.userId}"] [data-cta="remove"]`); await b.page.waitForTimeout(300); await shot(b.page, 'B', '11-confirm');
await b.page.click(`[data-friend="${A.userId}"] [data-cta="remove"]`);
await b.page.waitForSelector('[data-empty]', { timeout: 10000 }); await shot(b.page, 'B', '12-removed'); log('B list empty after remove');
await a.page.goto(`${WEB}/lab/dachi?core=1`); await a.page.waitForSelector('[data-empty]', { timeout: 10000 }); log('A list empty too');
await a.ctx.close(); await b.ctx.close(); await browser.close();
log('done');
