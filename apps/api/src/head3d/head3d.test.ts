import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { CommandTierDeriver } from './deriver';
import { alphaGate, declothe, fromLab, matchSkin, toLab } from './gates';
import { HEAD3D_CAP_YEN, HEAD3D_PRICE, Head3dPipeline, frontFails } from './pipeline';
import { RunwareTripo } from './tripo';

// design/spec/user-head-pipeline.md (owner OK 2026-12-19): the per-user 3D head, with mocks only (no paid call here).

vi.setConfig({ testTimeout: 30_000 });
const S = 256;
/** a cut-out chibi head: round head + short neck on transparent */
const head = () => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><ellipse cx="128" cy="110" rx="80" ry="88" fill="#e8b48f"/><rect x="112" y="190" width="32" height="40" fill="#e8b48f"/></svg>`)).png().toBuffer();
/** a bust: head and wide shoulders (the clothes the gate must catch) */
const bust = () => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><ellipse cx="128" cy="90" rx="60" ry="70" fill="#e8b48f"/><rect x="10" y="150" width="236" height="100" fill="#335"/></svg>`)).png().toBuffer();

const ok = { cover: null, oneHead: true, hat: false, coverKept: true, clothes: false, gentle: true, glassesKept: true, likeness: 7, leftOk: true, backOk: true, sameHair: true, why: '' };

function deps(o: { critic?: (q: string, n: number) => Record<string, unknown>; tripoFails?: number; pics?: () => Promise<Buffer> } = {}) {
  const prompts: string[] = [];
  let asks = 0;
  let tripoCalls = 0;
  const painter = { name: 'fake-gpt', generate: vi.fn(async (p: string) => (prompts.push(p), { data: await (o.pics ?? head)(), mime: 'image/png' })) };
  const cutter = { name: 'fake-cut', remove: async (i: { data: Buffer; mime: string }) => i };
  const critic = { name: 'fake-critic', chat: async () => '', perceive: async (_i: unknown, q: string) => JSON.stringify(o.critic ? o.critic(q, asks++) : ok) };
  const tripo = {
    make: vi.fn(async () => {
      tripoCalls++;
      if (tripoCalls <= (o.tripoFails ?? 0)) throw new Error('tripo 500');
      return { glb: Buffer.from('glTF-master'), usd: 0.3, ms: 90_000 };
    }),
  };
  const deriver = { derive: vi.fn(async () => ({ r: Buffer.from('r'), m: Buffer.from('m'), s: Buffer.from('s'), stats: {} })) };
  const pipe = new Head3dPipeline({ painter, cutter, critic, tripo, deriver, chibiStyle: { data: Buffer.from('style'), mime: 'image/webp' } });
  return { pipe, prompts, painter, tripo, deriver };
}
const painted = async () => ({ data: await head(), mime: 'image/png' });

describe('Head3dPipeline (painted head → chibi views → Tripo → tiers)', () => {
  it('makes the tiers from one Tripo call when every gate passes; the cost is counted', async () => {
    const t = deps();
    const r = await t.pipe.run(await painted());
    expect(r.ok).toBe(true);
    expect(r.tries).toEqual({ front: 1, left: 1, back: 1, critic: 2, tripo: 1 });
    expect(t.tripo.make).toHaveBeenCalledTimes(1);
    expect(r.tiers?.m.toString()).toBe('m');
    expect(r.yen).toBeGreaterThan(55);
    expect(r.yen).toBeLessThan(70);
    // the views: front first (from the painted head), then left and back from the front; a gentle closed smile, hats off
    expect(t.prompts[0]).toMatch(/CLOSED gentle smile/);
    expect(t.prompts[0]).toMatch(/WITHOUT it/);
    expect(t.prompts.slice(1).join()).toMatch(/LEFT side in full SIDE PROFILE/);
  });

  it('a hat left on the chibi front is caught and painted once more with the failure words', async () => {
    const t = deps({ critic: (q, n) => (n === 0 ? { ...ok, hat: true } : ok) });
    const r = await t.pipe.run(await painted());
    expect(r.ok).toBe(true);
    expect(r.tries.front).toBe(2);
    expect(t.prompts[1]).toMatch(/fix this from the last try: remove the hat/);
  });

  it('a hijab is kept: the covering is read from the painted head and a lost one fails the front', async () => {
    const t = deps({ critic: (q, n) => (n === 0 ? { ...ok, cover: 'hijab', coverKept: false } : { ...ok, cover: 'hijab' }) });
    const r = await t.pipe.run(await painted());
    expect(r.cover).toBe('hijab');
    expect(t.prompts[1]).toMatch(/keep the hijab exactly/);
  });

  it('shoulders / clothes fail the free alpha gate (no critic needed)', async () => {
    expect((await alphaGate(await bust(), false)).ok).toBe(false);
    expect((await alphaGate(await head(), false)).ok).toBe(true);
    // a hijab drapes wide at the bottom: not a failure then
    expect((await alphaGate(await bust(), true)).why).not.toMatch(/shoulders/);
  });

  it('two failed fronts = flagged, no views and no Tripo paid', async () => {
    const t = deps({ critic: () => ({ ...ok, clothes: true }) });
    const r = await t.pipe.run(await painted());
    expect(r.ok).toBe(false);
    expect(r.why).toMatch(/^front:/);
    expect(r.tries.front).toBe(2);
    expect(t.tripo.make).not.toHaveBeenCalled();
  });

  it('a wrong side view is re-rolled once (the views critic), the good one kept', async () => {
    const t = deps({ critic: (q) => (/three views/.test(q) ? { ...ok, leftOk: false, why: 'nose points right' } : ok) });
    const r = await t.pipe.run(await painted());
    expect(r.ok).toBe(true);
    expect(r.tries.left).toBe(2);
    expect(r.tries.back).toBe(1);
  });

  it('Tripo at most twice per look; two failures = flagged', async () => {
    const t = deps({ tripoFails: 5 });
    const r = await t.pipe.run(await painted());
    expect(r.ok).toBe(false);
    expect(r.why).toMatch(/^tripo/);
    expect(t.tripo.make).toHaveBeenCalledTimes(2);
    const t2 = deps({ tripoFails: 1 });
    expect((await t2.pipe.run(await painted())).ok).toBe(true);
  });

  it('the ¥120 cap per user per look: what was spent before counts, nothing is paid over it', async () => {
    const t = deps();
    const r = await t.pipe.run(await painted(), HEAD3D_CAP_YEN - 20);
    expect(r.ok).toBe(false);
    expect(r.why).toMatch(/cap ¥120 before tripo/);
    expect(t.tripo.make).not.toHaveBeenCalled();
    expect(r.yen).toBeLessThanOrEqual(HEAD3D_CAP_YEN);
    expect(HEAD3D_PRICE.tripo).toBeGreaterThan(40);
  });

  it('a flat black top under long braids is painted out locally (declothe), beards and dark hair kept', async () => {
    const S2 = 200;
    const pic = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S2}" height="${S2}"><ellipse cx="100" cy="70" rx="50" ry="60" fill="#8a5a3a"/><rect x="20" y="40" width="18" height="160" fill="#3a2414"/><rect x="162" y="40" width="18" height="160" fill="#3a2414"/><rect x="45" y="140" width="110" height="60" fill="#000"/></svg>`)).png().toBuffer();
    const r = await declothe(pic);
    expect(r.removed).toBeGreaterThan(0.1);
    const { data, info } = await sharp(r.png).raw().toBuffer({ resolveWithObject: true });
    const a = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
    expect(a(100, 190)).toBe(0); // the top: gone
    expect(a(28, 190)).toBe(255); // a braid: kept
    expect(a(100, 70)).toBe(255); // the face: kept
    expect((await declothe(await head())).removed).toBe(0);
  });

  it('the eye measure of the clean front view goes to the deriver (the neck line)', async () => {
    const t = deps();
    const eyes = vi.fn(async () => ({ eyeY: 0.6, eyeFrac: 0.18 }));
    const pipe = new Head3dPipeline({ ...(t.pipe as unknown as { d: object }).d, eyes } as never);
    await pipe.run(await painted());
    expect(eyes).toHaveBeenCalledTimes(1);
    expect(t.deriver.derive).toHaveBeenCalledWith(expect.any(Buffer), { eyeY: 0.6, eyeFrac: 0.18 });
  });

  it('the chibi views keep the painted head\'s skin tone (deep skin drifted lighter / more orange)', async () => {
    const t = deps();
    const seen: Buffer[] = [];
    const skin = vi.fn(async (b: Buffer) => (seen.push(b), seen.length === 1 ? ([47, 26, 30] as [number, number, number]) : ([52.5, 23, 36] as [number, number, number])));
    const pipe = new Head3dPipeline({ ...(t.pipe as unknown as { d: object }).d, skin } as never);
    const r = await pipe.run(await painted());
    expect(r.ok).toBe(true);
    expect(skin).toHaveBeenCalledTimes(2); // the painted head, then the chibi front
    // a deep-brown pixel near the chibi's skin moves toward the painted tone; a dark-hair pixel does not
    const px = await sharp({ create: { width: 2, height: 1, channels: 4, background: '#000' } }).raw().toBuffer();
    const [r1, g1, b1] = fromLab(52.5, 23, 36);
    px.set([r1, g1, b1, 255, 30, 20, 15, 255]);
    const out = await matchSkin(await sharp(px, { raw: { width: 2, height: 1, channels: 4 } }).png().toBuffer(), [52.5, 23, 36], [47, 26, 30]);
    const o = await sharp(out.png).raw().toBuffer();
    const lab = toLab(o[0], o[1], o[2]);
    expect(Math.abs(lab[0] - 47)).toBeLessThan(1.5);
    expect([o[4], o[5], o[6]]).toEqual([30, 20, 15]);
  });

  it('a head whose seat on the body fails its QA is flagged with the reason, never made ready', async () => {
    const t = deps();
    t.deriver.derive.mockResolvedValueOnce({ r: Buffer.from('r'), m: Buffer.from('m'), s: Buffer.from('s'), stats: { seatQa: { ok: false, fails: ['faceAhead 0.900 not in 0.4..0.6'] } } });
    const r = await t.pipe.run(await painted());
    expect(r.ok).toBe(false);
    expect(r.why).toBe('seat: faceAhead 0.900 not in 0.4..0.6');
  });

  it('the front failure words', () => {
    expect(frontFails('', { ...ok, hat: true, glassesKept: false }, null)).toEqual(['remove the hat or cap completely, show natural hair', 'keep the glasses']);
    expect(frontFails('', { ...ok, coverKept: false }, 'turban')).toEqual(['keep the turban exactly']);
    expect(frontFails('aspect 2.5', null, null)).toEqual(['aspect 2.5']);
  });
});

describe('RunwareTripo (mocked fetch)', () => {
  it('posts 4 views with the rich face limit, polls the async task and downloads the GLB', async () => {
    const bodies: unknown[] = [];
    let polls = 0;
    const fetchFn = vi.fn(async (url: string, init?: { body?: string }) => {
      if (url === 'https://cdn.example/head.glb') return new Response(Buffer.from('glTF-bytes'));
      const body = JSON.parse(init!.body!)[0];
      bodies.push(body);
      if (body.taskType === '3dInference') return Response.json({ data: [{ taskUUID: body.taskUUID, status: 'processing' }] });
      polls++;
      return Response.json({ data: polls < 2 ? [] : [{ taskUUID: body.taskUUID, cost: 0.3, outputs: { files: [{ url: 'https://cdn.example/head.glb' }] } }] });
    });
    const t = new RunwareTripo('KEY-NEVER-LOGGED', fetchFn as never, async () => undefined, 1, 5);
    const r = await t.make([Buffer.from('f'), Buffer.from('l'), Buffer.from('b'), Buffer.from('r')], 20000);
    expect(r.glb.toString()).toBe('glTF-bytes');
    expect(r.usd).toBe(0.3);
    const first = bodies[0] as { model: string; settings: { faceLimit: number }; inputs: { images: string[] } };
    expect(first.model).toBe('tripo:v3.1@0');
    expect(first.settings.faceLimit).toBe(20000);
    expect(first.inputs.images).toHaveLength(4);
  });

  it('an error task fails without the key in the message', async () => {
    const fetchFn = vi.fn(async (_u: string, init?: { body?: string }) => {
      const body = JSON.parse(init!.body!)[0];
      return Response.json({ data: [{ taskUUID: body.taskUUID, status: body.taskType === 'getResponse' ? 'error' : 'processing' }] });
    });
    const t = new RunwareTripo('KEY-NEVER-LOGGED', fetchFn as never, async () => undefined, 1, 3);
    await expect(t.make([Buffer.from('f'), Buffer.from('l'), Buffer.from('b'), Buffer.from('r')], 20000)).rejects.toThrow(/tripo error/);
    await t.make([Buffer.from('f'), Buffer.from('l'), Buffer.from('b'), Buffer.from('r')], 20000).catch((e) => expect(String(e)).not.toContain('KEY-NEVER-LOGGED'));
  });
});

describe('CommandTierDeriver', () => {
  it('runs the derive script on the master and reads r / m / s back (temp folder removed)', async () => {
    let dir = '';
    const run = vi.fn(async (_node: string, args: string[], env: NodeJS.ProcessEnv) => {
      dir = args[2];
      expect(env.M3D_TOOLS).toBe('/tools');
      expect(args.slice(3)).toEqual(['--eyes', '0.6,0.18']);
      for (const t of ['r', 'm', 's']) await writeFile(join(dir, `${t}.glb`), t.toUpperCase());
      return 'prune: …\n{"m":{"tris":3498}}\n';
    });
    const d = new CommandTierDeriver('/app/derive.mjs', '/tools', run);
    const t = await d.derive(Buffer.from('master'), { eyeY: 0.6, eyeFrac: 0.18 });
    expect([t.r.toString(), t.m.toString(), t.s.toString()]).toEqual(['R', 'M', 'S']);
    expect(t.stats).toEqual({ m: { tris: 3498 } });
    expect(run.mock.calls[0][1][0]).toBe('/app/derive.mjs');
    await expect(import('node:fs/promises').then((f) => f.stat(dir))).rejects.toThrow();
  });
});
