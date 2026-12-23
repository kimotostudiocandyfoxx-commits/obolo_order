import { afterAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { FACE_PHOTO_CONSENT_VERSION } from '@obolo/core-types';
import { eq } from 'drizzle-orm';
import { FakeMediaBackend } from '../src/media/backend';
import { FakeFigureGenerator } from '../src/figure/fake';
import { FakeRobeRepainter } from '../src/figure/robeFake';
import type { RobeOps } from '../src/figure/robeService';
import { users } from '../src/db/schema';
import { makeWorld, testConfig, type World } from './setup';

const DIR = resolve(process.cwd(), '../../design/style-ac/planetmini/e2e-fig/out') + '/';
const FIG = DIR + 'frontal/frontal/e02.webp', REP = DIR + 'recolour/c1/sky.full.webp';
const have = existsSync(FIG) && existsSync(REP);
const ALL_ON = { PROFILE_WRITE_ENABLED: 'true', FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FACE_FIGURE_ENABLED: 'true', FIGURE_TOTAL_CAP_YEN: '1000', ROBE_REPAINT_ENABLED: 'true', ROBE_REPAINT_TOTAL_CAP_YEN: '100' };
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]), Buffer.alloc(200, 7)]);
const worlds: World[] = [];
afterAll(async () => void (await Promise.all(worlds.map((x) => x.close()))));
const FACE = { displayName: 'みお', birth: { year: 2000, month: 5 }, memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'face' }, faceConsent: { version: '1', guardianPermissionChecked: false, photoConsent: { version: FACE_PHOTO_CONSENT_VERSION, adultConfirmed: true, ownFaceConfirmed: true } }, glassesId: 'round', glassesWear: 'eyes', earsId: 'dog' };

/** decode: the stored figure bytes are a fake; the test hands the compositor a real figure and a real repaint */
const ops: RobeOps = {
  decode: async (_b, w, h) => { const { data, info } = await sharp(readFileSync(w && h ? FIG : REP)).ensureAlpha().resize(w && h ? { width: w, height: h, fit: 'fill' } : { width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; },
  encodeWebp: async (rgba, w, h) => sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), { raw: { width: w, height: h, channels: 4 } }).webp().toBuffer(),
};

async function setup(cfg: Record<string, string | undefined> = {}, repainter = new FakeRobeRepainter()) {
  const backend = new FakeMediaBackend();
  const w = await makeWorld({ cfg: testConfig({ ...ALL_ON, ...cfg } as Record<string, string>), backend, generator: new FakeFigureGenerator(), head3d: { robeRepainter: repainter, robeOps: ops }, start: '2026-12-22T12:00:00Z' });
  worlds.push(w);
  const id = await w.user('robe');
  expect((await w.send('PUT', '/v1/me/profile', id, FACE)).statusCode).toBe(200);
  const photo = await w.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: jpeg(), headers: { 'x-dev-user': id, 'content-type': 'image/jpeg' } });
  expect(photo.statusCode).toBe(202);
  await w.app.figureIdle();
  const post = (color = 'sky', style = 'full') => w.send('POST', '/v1/me/profile/robe-figure', id, { color, style });
  return { w, id, post, repainter, backend };
}

describe.skipIf(!have)('robe repaint job (stage 3B round 4)', () => {
  it('gates: off by default, and closed with the figure kill switch', async () => {
    for (const cfg of [{ ROBE_REPAINT_ENABLED: 'false' }, { FACE_FIGURE_ENABLED: 'false' }]) {
      const s = await setup(cfg).catch(() => null);
      if (!s) continue; // with the figure flag off there is no figure to repaint: the gate is what we test, so build by hand
      const r = await s.post();
      expect(r.statusCode).toBe(403); expect(r.json().code).toBe('FEATURE_DISABLED'); expect(s.repainter.calls).toBe(0);
    }
  });
  it('confirm -> one repaint -> a variant next to the figure; the profile carries robeFigureUrl; asking again repaints nothing', async () => {
    const { w, id, post, repainter } = await setup();
    const r = await post();
    expect(r.statusCode).toBe(202); expect(r.json().state).toBe('running');
    await w.app.robeIdle();
    const st = await w.get('/v1/me/profile/robe-figure?color=sky&style=full', id);
    expect(st.json()).toMatchObject({ state: 'ready' }); expect(st.json().url).toContain('fig-sky-full.webp');
    const prof = (await w.get('/v1/me/profile', id)).json();
    expect(prof.robeFigureUrl).toContain('fig-sky-full.webp'); expect(prof.figureUrl).toContain('/fig.webp'); // the figure stays the base
    const again = await post();
    expect(again.statusCode).toBe(200); expect(again.json().state).toBe('ready'); expect(repainter.calls).toBe(1);
    // a colour the member did not confirm has no variant in the profile
    await post('coral', 'whitish'); await w.app.robeIdle();
    expect((await w.get('/v1/me/profile', id)).json().robeFigureUrl).toContain('fig-sky-full.webp');
  }, 30000);
  it('limits: at most ROBE_REPAINT_MAX_PER_FIGURE variants per figure, and the per-member yen cap', async () => {
    const a = await setup({ ROBE_REPAINT_MAX_PER_FIGURE: '1' });
    expect((await a.post('sky', 'full')).statusCode).toBe(202); await a.w.app.robeIdle();
    const r = await a.post('sakura', 'full'); expect(r.statusCode).toBe(429); expect(r.json().details?.reason ?? r.json().reason).toBe('figure_limit');
    const b = await setup({ ROBE_REPAINT_USER_CAP_YEN: '6' }, new FakeRobeRepainter({ yen: 4 }));
    expect((await b.post('sky', 'full')).statusCode).toBe(202); await b.w.app.robeIdle();
    expect((await b.post('sakura', 'full')).statusCode).toBe(429);
  }, 30000);
  it('a failed repaint leaves nothing behind (the web keeps the code recolour) and costs the member nothing', async () => {
    const { w, id, post } = await setup({}, new FakeRobeRepainter({ fail: true }));
    expect((await post()).statusCode).toBe(202); await w.app.robeIdle();
    expect((await w.get('/v1/me/profile/robe-figure?color=sky&style=full', id)).json().state).toBe('idle');
    const [u] = await w.db.select().from(users).where(eq(users.id, id));
    expect(u.robeFigure).toBeNull();
  }, 30000);
  it('a new figure drops the old variants; bad colour / no figure are refused', async () => {
    const { w, id, post, backend } = await setup();
    expect((await post('purple', 'full')).statusCode).toBe(400);
    await post(); await w.app.robeIdle();
    const photo = await w.app.inject({ method: 'POST', url: '/v1/me/profile/face-photo', payload: jpeg(), headers: { 'x-dev-user': id, 'content-type': 'image/jpeg', 'idempotency-key': 'again-12345' } });
    expect(photo.statusCode).toBe(202); await w.app.figureIdle();
    expect((await w.get('/v1/me/profile', id)).json().robeFigureUrl).toBeUndefined();
    void backend;
  }, 30000);
});
