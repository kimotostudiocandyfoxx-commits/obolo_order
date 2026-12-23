import { describe, expect, it } from 'vitest';
import type { ModelOps } from '../src/head3d/imageOps';
import { RunwareHead3dModeller } from '../src/head3d/runware';
import { Head3dError } from '../src/head3d/types';

const KEY = 'SECRET-KEY-ABCDEFGH';
const FIG = Buffer.from('figure-bytes');
const ops = (o: { gate?: (n: number) => { ok: boolean; why: string } } = {}): ModelOps => {
  let n = 0;
  return {
    rgba: async () => ({ data: new Uint8Array(4), width: 1, height: 1 }),
    card: async (b) => b,
    headCrop: async () => Buffer.from('crop'),
    flatSquare: async (b) => b,
    toJpeg: async (b) => b,
    small: async (b) => b,
    webp: async (b) => b,
    alphaGate: async () => (o.gate ? o.gate(++n) : { ok: true, why: '' }),
    cleanViews: async (v) => ({ ...v, right: v.left }),
  };
};
/** a Runware that answers every call; records them */
function provider(o: { fail3d?: boolean; critic?: Record<string, unknown> | null } = {}) {
  const calls: Array<{ url: string; body: any; auth: string | null }> = [];
  const f: typeof fetch = async (input, init) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    const auth = (init?.headers as Record<string, string> | undefined)?.authorization ?? null;
    calls.push({ url, body, auth });
    const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.startsWith('https://files.test/')) return new Response(Buffer.from('file:' + url), { status: 200 });
    if (url.endsWith('/chat/completions')) return json({ choices: [{ message: { content: JSON.stringify(o.critic ?? { oneHead: true, clothes: false, glasses: true, ears: true, same: true, leftOk: true, backOk: true }) } }], usage: { cost: 0.0025 } });
    const t = body[0];
    if (t.taskType === 'imageInference') return json({ data: [{ taskUUID: t.taskUUID, imageURL: 'https://files.test/img.png', cost: 0.03 }] });
    if (t.taskType === 'removeBackground') return json({ data: [{ taskUUID: t.taskUUID, imageURL: 'https://files.test/cut.png', cost: 0.0017 }] });
    if (t.taskType === '3dInference') {
      if (o.fail3d) return json({ errors: [{ code: 'serverError', message: 'PROMPT-FRAGMENT-LEAK' }] });
      return json({ data: [{ taskUUID: t.taskUUID, outputs: { files: [{ url: 'https://files.test/head.glb' }] }, cost: 0.3 }] });
    }
    return json({});
  };
  return { f, calls };
}
const make = (p: ReturnType<typeof provider>, extra: Record<string, unknown> = {}, ops_: ModelOps = ops()) => new RunwareHead3dModeller({ apiKey: KEY, ops: ops_, fetch: p.f, pollMs: 1, ...extra });

describe('the real modeller against a mock provider (no network, no key, no spend)', () => {
  it('the chain: head front, left + back, critic checks, Tripo 4-view; cost from the provider fields; the key only in the Authorization header', async () => {
    const p = provider();
    const r = await make(p).model({ figure: FIG, earsId: 'fox' });
    const kinds = p.calls.filter((c) => c.body).map((c) => (Array.isArray(c.body) ? c.body[0].taskType : 'chat'));
    expect(kinds.filter((k) => k === 'imageInference')).toHaveLength(3); // front, left, back
    expect(kinds.filter((k) => k === 'removeBackground')).toHaveLength(3);
    expect(kinds.filter((k) => k === '3dInference')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'chat')).toHaveLength(2); // front critic + views critic
    const tripo = p.calls.find((c) => c.body?.[0]?.taskType === '3dInference')!.body[0];
    expect(tripo).toMatchObject({ model: 'tripo:v3.1@0', settings: { faceLimit: 20000, pbr: false, textureAlignment: 'original_image' }, includeCost: true });
    expect(tripo.inputs.images).toHaveLength(4);
    const img = p.calls.filter((c) => c.body?.[0]?.taskType === 'imageInference').map((c) => c.body[0]);
    expect(img.every((x) => x.model === 'openai:gpt-image@2.5-sunburst' && x.settings.quality === 'medium')).toBe(true);
    expect(img[0].positivePrompt).toContain('pointed orange fox ears');
    expect(img[0].positivePrompt).toContain('round dark sunglasses');
    // the key travels in the header only
    for (const c of p.calls) { expect(JSON.stringify(c.body ?? '')).not.toContain(KEY); expect(c.url).not.toContain(KEY); }
    expect(p.calls.filter((c) => c.auth).every((c) => c.auth === `Bearer ${KEY}`)).toBe(true);
    // 3 pictures 0.03 + 3 cuts 0.0017 + 2 critics 0.0025 + Tripo 0.3 = 0.4001 USD -> x160
    expect(r.yen).toBeCloseTo(0.4001 * 160, 1);
    expect(r.attempts).toBe(4); // front, left, back, Tripo
    expect(r.rawGlb.toString()).toBe('file:https://files.test/head.glb');
    expect(r.route).toBe('figure-4view-tripo');
  });
  it('a failing free gate re-rolls the front once with the failure words; a second failure is a quality error (not retried by the service)', async () => {
    const p = provider();
    const m = make(p, {}, ops({ gate: (n) => (n === 1 ? { ok: false, why: 'wide bottom 0.9 (shoulders / clothes?)' } : { ok: true, why: '' }) }));
    await m.model({ figure: FIG, earsId: 'dog' });
    const fronts = p.calls.filter((c) => c.body?.[0]?.taskType === 'imageInference').map((c) => c.body[0].positivePrompt as string);
    expect(fronts[1]).toContain('IMPORTANT, fix this from the last try: wide bottom');
    const q = provider();
    const bad = make(q, {}, ops({ gate: () => ({ ok: false, why: 'pieces' }) }));
    const e = (await bad.model({ figure: FIG, earsId: 'dog' }).catch((x) => x)) as Head3dError;
    expect(e).toBeInstanceOf(Head3dError);
    expect(e).toMatchObject({ code: 'quality', retryable: false });
    expect(e.spentYen).toBeGreaterThan(0);
  });
  it('a failed critic answer (wrong glasses) re-rolls the front; the views critic re-rolls only the failing view', async () => {
    const p = provider({ critic: { oneHead: true, clothes: false, glasses: true, ears: true, same: true, leftOk: false, backOk: true, why: 'left is a three-quarter view' } });
    await make(p).model({ figure: FIG, earsId: 'dog' });
    const pics = p.calls.filter((c) => c.body?.[0]?.taskType === 'imageInference').map((c) => c.body[0].positivePrompt as string);
    expect(pics).toHaveLength(4); // front, left, back + ONE left again
    expect(pics[3]).toContain('LEFT side');
    expect(pics[3]).toContain('left is a three-quarter view');
  });
  it('provider errors carry the provider code only (never the prompt, the key or a picture); the spend so far is reported; Tripo failure is retryable', async () => {
    const p = provider({ fail3d: true });
    const e = (await make(p).model({ figure: FIG, earsId: 'dog' }).catch((x) => x)) as Head3dError;
    expect(e.code).toBe('upstream');
    expect(e.retryable).toBe(true);
    expect(e.message).toBe('provider error serverError');
    expect(e.message + JSON.stringify(e)).not.toMatch(/PROMPT-FRAGMENT-LEAK|SECRET-KEY|figure-bytes/);
    expect(e.spentYen).toBeGreaterThan(0.09 * 160); // the pictures were paid
  });
  it('the per-person cap stops a second paid attempt (and Tripo) before it is paid', async () => {
    const p = provider();
    const e = (await make(p, { userCapYen: 8 }).model({ figure: FIG, earsId: 'dog' }).catch((x) => x)) as Head3dError;
    expect(e).toMatchObject({ code: 'budget', retryable: false });
    expect(p.calls.some((c) => c.body?.[0]?.taskType === '3dInference')).toBe(false);
  });
  it('no key -> refuses to be built', () => {
    expect(() => new RunwareHead3dModeller({ apiKey: '', ops: ops() })).toThrow(/RUNWARE_API_KEY/);
  });
});
