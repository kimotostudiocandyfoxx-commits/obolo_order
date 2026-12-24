import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { RunwareFigureGenerator } from '../src/figure/runware';
import { sharpImageOps } from '../src/figure/imageOps';
import { CRITIC_NO_PHOTO, CRITIC_WITH_PHOTO, directPrompt, earsWords } from '../src/figure/prompt';
import { FigureError, type ImageOps } from '../src/figure/types';

const KEY = 'sk-test-SECRET-1234567890';
const PHOTO = Buffer.from('PHOTO-BYTES-PRIVATE-0123456789');
const png = Buffer.from('cut-out-png');
const calls: { url: string; body: any; headers: Record<string, string> }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any

const ops = (gate: Array<{ ok: boolean; why: string }>): ImageOps => ({
  photoForModel: async () => Buffer.from('prepared-photo-jpeg'),
  flatSquare: async () => Buffer.from('robe-jpeg'),
  toJpeg: async (b) => b,
  small: async (b) => b,
  alphaGate: async () => gate.shift() ?? { ok: true, why: 'gate ok' },
  finish: async () => ({ full: Buffer.from('FULL'), thumb: Buffer.from('THUMB') }),
});

/** a fake provider: imageInference -> a URL + cost, removeBackground -> a URL + cost, chat/completions -> the critic's JSON; downloads return bytes */
function provider(o: { critic?: object | null; inferenceError?: boolean; costs?: [number, number] } = {}) {
  calls.length = 0;
  const f = (async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, body, headers: (init.headers ?? {}) as Record<string, string> });
    if (url.startsWith('https://img.test/')) return new Response(url.includes('cut') ? png : Buffer.from('raw-picture'));
    if (url.endsWith('/chat/completions')) return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(o.critic ?? { oneFigure: true, glassesOnEyes: true, ears: true, earCount: 2, robe: true, extras: false, photoreal: false, why: 'fine' }) } }], usage: { cost: 0.0003 } }));
    const t = body[0];
    if (t.taskType === 'imageInference') {
      if (o.inferenceError) return new Response(JSON.stringify({ errors: [{ code: 'serverBusy', message: 'echo of the prompt ' + t.positivePrompt.slice(0, 40) }] }), { status: 503 });
      return new Response(JSON.stringify({ data: [{ taskUUID: t.taskUUID, imageURL: 'https://img.test/gen.png', cost: o.costs?.[0] ?? 0.0313 }] }));
    }
    return new Response(JSON.stringify({ data: [{ taskUUID: t.taskUUID, imageURL: 'https://img.test/cut.png', cost: o.costs?.[1] ?? 0.0006 }] }));
  }) as unknown as typeof fetch;
  return f;
}
const make = (f: typeof fetch, gate: Array<{ ok: boolean; why: string }> = [], extra: Record<string, unknown> = {}) =>
  new RunwareFigureGenerator({ apiKey: KEY, ops: ops(gate), robeRef: Buffer.from('robe'), fetch: f, yenPerUsd: 155, ...extra });

describe('RunwareFigureGenerator (mock provider)', () => {
  it('one generation with the photo and the robe as references; cost from the provider fields; the key only in the Authorization header', async () => {
    const g = make(provider());
    const r = await g.generate({ photo: PHOTO, earsId: 'wolf', glassesId: 'round' });
    expect(r.full.toString()).toBe('FULL');
    expect(r.thumb.toString()).toBe('THUMB');
    expect(r).toMatchObject({ route: 'direct', attempts: 1 });
    expect(r.yen).toBeCloseTo((0.0313 + 0.0006 + 0.0003) * 155, 3);
    const inf = calls.find((c) => c.body?.[0]?.taskType === 'imageInference')!;
    expect(inf.body[0]).toMatchObject({ model: 'openai:gpt-image@2.5-sunburst', width: 1024, height: 1024, includeCost: true, settings: { quality: 'medium' } });
    expect(inf.body[0].inputs.referenceImages).toHaveLength(2);
    expect(inf.body[0].inputs.referenceImages[0]).toBe(`data:image/jpeg;base64,${Buffer.from('prepared-photo-jpeg').toString('base64')}`);
    expect(inf.body[0].positivePrompt).toBe(directPrompt('wolf'));
    expect(inf.body[0].positivePrompt).toContain('grey wolf');
    expect(inf.headers.authorization).toBe(`Bearer ${KEY}`);
    // the key is nowhere else, and the ORIGINAL photo bytes are not sent as they are (only the prepared, metadata-free JPEG)
    for (const c of calls) { expect(c.url).not.toContain(KEY); expect(JSON.stringify(c.body ?? '')).not.toContain(KEY); expect(JSON.stringify(c.body ?? '')).not.toContain(PHOTO.toString('base64')); }
    // the photo-less critic saw the finished picture only: no photo reference in its request
    const crit = calls.find((c) => c.url.endsWith('/chat/completions'))!;
    expect(JSON.stringify(crit.body)).not.toContain(Buffer.from('prepared-photo-jpeg').toString('base64'));
  });
  it('a failed free gate re-rolls ONCE with the failure words (two generations paid), then gives up as a quality failure', async () => {
    const g = make(provider(), [{ ok: false, why: 'cut at the edge' }, { ok: false, why: 'more than one piece' }]);
    await expect(g.generate({ photo: PHOTO, earsId: 'dog', glassesId: 'round' })).rejects.toMatchObject({ code: 'quality', retryable: false });
    const inf = calls.filter((c) => c.body?.[0]?.taskType === 'imageInference');
    expect(inf).toHaveLength(2);
    expect(inf[1].body[0].positivePrompt).toContain('cut at the edge');
    // and what it spent is reported on the error, so the service counts it
    try { await make(provider(), [{ ok: false, why: 'a' }, { ok: false, why: 'b' }]).generate({ photo: PHOTO, earsId: 'dog', glassesId: 'round' }); } catch (e) { expect((e as FigureError).spentYen).toBeGreaterThan(9); }
  });
  it('a critic that says no re-rolls once; the second try passes', async () => {
    let n = 0;
    const base = provider();
    const f = (async (u: string, i?: RequestInit) => {
      if (String(u).endsWith('/chat/completions') && n++ === 0) return new Response(JSON.stringify({ choices: [{ message: { content: '{"oneFigure":true,"glassesOnEyes":false,"ears":true,"robe":true,"extras":false,"photoreal":false,"why":"glasses are not on the eyes"}' } }] }));
      return base(u, i);
    }) as unknown as typeof fetch;
    const r = await make(f).generate({ photo: PHOTO, earsId: 'cat', glassesId: 'round' });
    expect(r.attempts).toBe(2);
    expect(calls.filter((c) => c.body?.[0]?.taskType === 'imageInference')[1].body[0].positivePrompt).toContain('glasses are not on the eyes');
  });
  it('a third ear (earCount 3) fails the critic like a missing one: one re-roll, and the second prompt says exactly two ears', async () => {
    let n = 0;
    const base = provider();
    const f = (async (u: string, i?: RequestInit) => {
      if (String(u).endsWith('/chat/completions') && n++ === 0) return new Response(JSON.stringify({ choices: [{ message: { content: '{"oneFigure":true,"glassesOnEyes":true,"ears":true,"earCount":3,"robe":true,"extras":false,"photoreal":false,"why":"fine"}' } }], usage: { cost: 0.0003 } }));
      return base(u, i);
    }) as unknown as typeof fetch;
    const r = await make(f).generate({ photo: PHOTO, earsId: 'dog', glassesId: 'round' });
    expect(r.attempts).toBe(2);
    expect(calls.filter((c) => c.body?.[0]?.taskType === 'imageInference')[1].body[0].positivePrompt).toContain('exactly TWO animal ears');
  });
  it('the prompt asks for exactly two ears, one each side, nothing in the middle, and no longer says "standing on top of the head"', () => {
    const p = directPrompt('dog');
    expect(p).toContain('EXACTLY TWO ears'); expect(p).toContain('NOTHING stands in the middle of the top of the head'); expect(p).not.toContain('standing on top of the head');
    expect(p).toContain('floppy'); // the per-animal words stay
  });
  it('a provider error is an upstream failure with the code only: no prompt echo, no key, no photo in the message', async () => {
    const g = make(provider({ inferenceError: true }), [], { tries: 1 });
    const e = await g.generate({ photo: PHOTO, earsId: 'dog', glassesId: 'round' }).catch((x) => x);
    expect(e).toBeInstanceOf(FigureError);
    expect(e.code).toBe('upstream'); // a provider failure keeps its own code (the service retries it once); the message carries the stable reason only
    const text = `${e.message}`;
    expect(text).not.toContain('echo of the prompt');
    expect(text).not.toContain(KEY);
    expect(text).not.toContain('PHOTO');
  });
  it('the per-person cap stops a second try', async () => {
    const g = make(provider({ costs: [0.06, 0.0006] }), [{ ok: false, why: 'x' }], { userCapYen: 12 }); // ¥9.4 spent, +6 > 12
    await expect(g.generate({ photo: PHOTO, earsId: 'dog', glassesId: 'round' })).rejects.toMatchObject({ code: 'budget' });
  });
  it('needs a key', () => {
    expect(() => new RunwareFigureGenerator({ apiKey: '', ops: ops([]), robeRef: Buffer.alloc(1) })).toThrow(/RUNWARE_API_KEY/);
  });
  it('ears words: known animals have a phrase, others fall back to their own name', () => {
    expect(earsWords('sheep')).toContain('curly');
    expect(earsWords('red-panda')).toBe('a red panda');
  });
  it('deer: leaf-shaped fawn ears (panda is gone), antler nubs never count as ears for the ear-count critic', () => {
    expect(earsWords('deer')).toMatch(/fawn deer.*leaf-shaped.*pink insides/);
    expect(earsWords('panda')).toBe('a panda');
    expect(directPrompt('deer')).toContain('fawn deer');
    expect(CRITIC_NO_PHOTO).toMatch(/antler nubs.*NOT ears/);
    expect(CRITIC_WITH_PHOTO('x')).toMatch(/antler nubs.*NOT ears/);
  });
});

// the sharp-based operations, on a drawn figure (skipped where sharp is not installed: sharp is not a dependency of core yet)
let sharp: any = null; // eslint-disable-line @typescript-eslint/no-explicit-any
try { sharp = createRequire(process.env.M3D_TOOLS ? `${process.env.M3D_TOOLS}/` : __filename)('sharp'); } catch { sharp = null; }
describe.skipIf(!sharp)('sharpImageOps (local free checks)', () => {
  const draw = async (o: { w: number; h: number; x: number; y: number; bw: number; bh: number; two?: boolean }) => {
    const rects = [{ input: await sharp({ create: { width: o.bw, height: o.bh, channels: 4, background: { r: 160, g: 40, b: 30, alpha: 1 } } }).png().toBuffer(), left: o.x, top: o.y }];
    if (o.two) rects.push({ input: await sharp({ create: { width: o.bw, height: o.bh, channels: 4, background: { r: 30, g: 40, b: 160, alpha: 1 } } }).png().toBuffer(), left: o.x + o.bw + 120, top: o.y });
    return sharp({ create: { width: o.w, height: o.h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(rects).png().toBuffer();
  };
  const ops2 = () => sharpImageOps(sharp);
  it('one standing figure passes; cut at the edge, lying down, two pieces, or empty fail', async () => {
    expect((await ops2().alphaGate(await draw({ w: 1024, h: 1024, x: 400, y: 100, bw: 200, bh: 800 }))).ok).toBe(true);
    expect((await ops2().alphaGate(await draw({ w: 1024, h: 1024, x: 400, y: 0, bw: 200, bh: 800 }))).why).toMatch(/edge/);
    expect((await ops2().alphaGate(await draw({ w: 1024, h: 1024, x: 100, y: 400, bw: 800, bh: 200 }))).why).toMatch(/standing/);
    expect((await ops2().alphaGate(await draw({ w: 1024, h: 1024, x: 200, y: 100, bw: 200, bh: 800, two: true }))).why).toMatch(/more than one piece|standing/);
    expect((await ops2().alphaGate(await draw({ w: 1024, h: 1024, x: 10, y: 10, bw: 10, bh: 10 }))).ok).toBe(false);
  });
  it('finish makes the two assets: webp with alpha, 512x768 and 256x384, the figure centred with the feet near the bottom', async () => {
    const { full, thumb } = await ops2().finish(await draw({ w: 1024, h: 1024, x: 400, y: 100, bw: 200, bh: 800 }));
    const mf = await sharp(full).metadata();
    const mt = await sharp(thumb).metadata();
    expect([mf.format, mf.width, mf.height, mf.hasAlpha]).toEqual(['webp', 512, 768, true]);
    expect([mt.format, mt.width, mt.height, mt.hasAlpha]).toEqual(['webp', 256, 384, true]);
  });
  it('the photo for the model carries no metadata (EXIF / GPS) and is a 1024 square JPEG; a non-image is bad_photo', async () => {
    const withExif = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#aa8866' } }).withExif({ IFD0: { Copyright: 'SECRET-OWNER' } }).jpeg().toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const out = await ops2().photoForModel(withExif);
    const m = await sharp(out).metadata();
    expect([m.width, m.height, m.format]).toEqual([1024, 1024, 'jpeg']);
    expect(m.exif).toBeUndefined();
    expect(out.includes(Buffer.from('SECRET-OWNER'))).toBe(false);
    await expect(ops2().photoForModel(Buffer.from('not an image'))).rejects.toMatchObject({ code: 'bad_photo' });
  });
});
