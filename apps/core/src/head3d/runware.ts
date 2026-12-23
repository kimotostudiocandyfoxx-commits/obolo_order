import { randomUUID } from 'node:crypto';
import type { ModelOps } from './imageOps';
import { FRONT_Q, VIEWS_Q, earsOf, frontPrompt, sidePrompt } from './prompt';
import { Head3dError, type Head3dModelRequest, type Head3dModelResult, type Head3dModeller } from './types';

/**
 * The REAL modeller: Runware only (GPT image 2.5 "sunburst" for the head-only views, the background cut, Gemini as a picture-only critic, Tripo 3.1
 * 4-view for the model). It is validated by the dispatch-only lab workflow on SYNTHETIC figures (scripts/head3d/figure-lab.mjs is the same chain);
 * the key exists only as a GitHub secret / the deployed service's secret, never in a file.
 *
 * Input is the finished FIGURE picture, never a photo. Measured on 3 synthetic people (HEAD3D-3B.md): front ¥4.0, left + back ¥4.87 each,
 * critic ¥0.4, Tripo ¥46.5 = ¥60.6 per head at ¥155 / USD, 155 s of wall time (30 + 25 + 7 + 93), all first try.
 */
export interface RunwareHead3dOptions {
  apiKey: string;
  ops: ModelOps;
  model?: string;
  cutModel?: string;
  criticModel?: string;
  tripoModel?: string;
  critic?: boolean;
  yenPerUsd?: number;
  /** hard cap on what ONE call to `model` may spend */
  userCapYen?: number;
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** poll interval for async tasks (tests make it tiny) */
  pollMs?: number;
}
const BASE = 'https://api.runware.ai/v1';
type J = { data?: Array<Record<string, any>>; errors?: Array<{ code?: string }> };
/* eslint-disable @typescript-eslint/no-explicit-any */

export class RunwareHead3dModeller implements Head3dModeller {
  readonly name = 'runware-tripo';
  private readonly o: Required<Omit<RunwareHead3dOptions, 'fetch'>>;
  private readonly f: typeof fetch;
  constructor(o: RunwareHead3dOptions) {
    if (!o.apiKey) throw new Error('RUNWARE_API_KEY is not set');
    this.f = o.fetch ?? fetch;
    this.o = { model: 'openai:gpt-image@2.5-sunburst', cutModel: 'runware:109@1', criticModel: 'google:gemini@3.8-flash', tripoModel: 'tripo:v3.1@0', critic: true, yenPerUsd: 160, userCapYen: 120, baseUrl: BASE, timeoutMs: 240_000, pollMs: 4000, ...o };
  }

  private async api(body: unknown, ms: number, signal?: AbortSignal): Promise<J> {
    const res = await this.f(this.o.baseUrl, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${this.o.apiKey}` }, body: JSON.stringify(body), signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms) });
    const j = (await res.json().catch(() => ({}))) as J;
    const got = (j.data ?? []).some((d) => d.imageURL || d.outputs);
    if (j.errors?.length && !got) {
      const code = String(j.errors[0].code ?? res.status); // the code only: a message may echo a prompt fragment
      throw new Head3dError('upstream', `provider error ${code}`, !/invalid|unsupported|content|moderat|policy|safety/i.test(code));
    }
    if (!res.ok && !got) throw new Head3dError('upstream', `provider status ${res.status}`);
    return j;
  }
  private async poll(taskUUID: string, key: 'imageURL' | 'outputs', tries: number, signal?: AbortSignal): Promise<Record<string, any>> {
    for (let k = 0; k < tries; k++) {
      await new Promise((r) => setTimeout(r, this.o.pollMs));
      const j = await this.api([{ taskType: 'getResponse', taskUUID }], 60_000, signal);
      const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
      if (d?.status === 'error') throw new Head3dError('upstream', 'provider task failed');
      if (key === 'imageURL' ? d?.imageURL : d?.outputs?.files?.length) return d!;
    }
    throw new Head3dError('timeout', 'the provider took too long');
  }
  private async download(url: string, signal?: AbortSignal): Promise<Buffer> {
    const res = await this.f(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Head3dError('upstream', `download status ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  private uri = (b: Buffer, m = 'image/jpeg') => `data:${m};base64,${b.toString('base64')}`;

  /** one picture (+ cut): the cut-out PNG */
  private async picture(prompt: string, refs: Buffer[], acc: { usd: number }, signal?: AbortSignal): Promise<Buffer> {
    const taskUUID = randomUUID();
    const j = await this.api([{ taskType: 'imageInference', taskUUID, model: this.o.model, positivePrompt: prompt.slice(0, 3000), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: refs.map((r) => this.uri(r)) }, settings: { quality: 'medium' } }], this.o.timeoutMs, signal);
    const d = ((j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL) ?? (await this.poll(taskUUID, 'imageURL', 60, signal))) as Record<string, any>;
    acc.usd += Number(d.cost ?? 0);
    const jpg = await this.o.ops.toJpeg(await this.download(String(d.imageURL), signal));
    const t = randomUUID();
    const cj = await this.api([{ taskType: 'removeBackground', taskUUID: t, model: this.o.cutModel, inputImage: this.uri(jpg), outputType: 'URL', outputFormat: 'PNG', includeCost: true }], 120_000, signal);
    const cd = (cj.data ?? []).find((r) => r.imageURL) ?? (await this.poll(t, 'imageURL', 60, signal));
    acc.usd += Number(cd.cost ?? 0);
    return this.download(String(cd.imageURL), signal);
  }

  private async critic(images: Array<[string, Buffer]>, question: string, acc: { usd: number }, signal?: AbortSignal): Promise<Record<string, unknown> | null> {
    if (!this.o.critic) return null;
    const parts: unknown[] = [];
    for (const [label, buf] of images) parts.push({ type: 'text', text: `Picture ${label}:` }, { type: 'image_url', image_url: { url: this.uri(await this.o.ops.small(buf)) } });
    parts.push({ type: 'text', text: question + '\nAnswer with ONE JSON object only, no other text.' });
    try {
      const res = await this.f(`${this.o.baseUrl}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${this.o.apiKey}` }, body: JSON.stringify({ model: this.o.criticModel, messages: [{ role: 'user', content: parts }], max_tokens: 1500 }), signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(90_000)]) : AbortSignal.timeout(90_000) });
      const j = (await res.json().catch(() => ({}))) as any;
      const u = j.usage ?? {};
      acc.usd += Number(u.cost ?? j.cost ?? 0) || (((u.prompt_tokens ?? 0) * 0.5 + (u.completion_tokens ?? 0) * 3) / 1e6);
      const m = String(j?.choices?.[0]?.message?.content ?? '').match(/\{[\s\S]*\}/);
      return m ? (JSON.parse(m[0]) as Record<string, unknown>) : null;
    } catch {
      return null; // a critic that cannot answer never blocks a picture that passed the free gate
    }
  }

  async model(req: Head3dModelRequest, opts: { signal?: AbortSignal } = {}): Promise<Head3dModelResult> {
    const acc = { usd: 0 };
    try {
      return await this.run(req, opts.signal, acc);
    } catch (e) {
      if (e instanceof Head3dError) e.spentYen = acc.usd * this.o.yenPerUsd;
      throw e;
    }
  }
  private overCap(acc: { usd: number }, more: number) {
    if (acc.usd * this.o.yenPerUsd + more > this.o.userCapYen) throw new Head3dError('budget', 'the per-person cap was reached', false);
  }

  private async run(req: Head3dModelRequest, signal: AbortSignal | undefined, acc: { usd: number }): Promise<Head3dModelResult> {
    const t0 = Date.now(), ops = this.o.ops;
    let attempts = 0;
    const crop = await ops.headCrop(req.figure).catch(() => { throw new Head3dError('bad_figure', 'the figure picture cannot be read', false); });
    // 1. head-only front (+ gate + critic), one re-roll
    let front: Buffer | null = null, fix = '';
    for (let tr = 1; tr <= 2 && !front; tr++) {
      if (tr > 1) this.overCap(acc, 6);
      attempts++;
      const png = await this.picture(frontPrompt(req.earsId, fix), [crop], acc, signal);
      const g = await ops.alphaGate(png);
      const q = await this.critic([['A', req.figure], ['B', png]], FRONT_Q(req.earsId), acc, signal);
      const fails: string[] = [];
      if (!g.ok) fails.push(g.why);
      if (q?.oneHead === false) fails.push('draw exactly one head');
      if (q?.clothes === true) fails.push('no robe, no hood, no collar, no shoulders, no body (long hair, braids and a hijab keep their full length)');
      if (q?.glasses === false) fails.push('round dark sunglasses fully covering both eyes');
      if (q?.ears === false || (typeof q?.earCount === 'number' && q.earCount !== 2)) fails.push(`exactly TWO ${earsOf(req.earsId)}, one each side of the head, nothing in the middle`);
      if (q?.same === false) fails.push('the same character as the reference');
      if (!fails.length) front = png;
      else fix = fails.join('; ');
    }
    if (!front) throw new Head3dError('quality', `no acceptable head front view (${fix.slice(0, 160)})`, false);
    const frontWebp = await ops.webp(front);
    // 2. left + back in parallel (gate, one re-roll each), one views critic, a failing view re-rolled once more
    const side = async (name: 'left' | 'back', extra = ''): Promise<Buffer> => {
      let f2 = extra;
      for (let tr = 1; tr <= 2; tr++) {
        if (tr > 1) this.overCap(acc, 6);
        attempts++;
        const png = await this.picture(sidePrompt(req.earsId, name, f2), [await ops.flatSquare(front!), crop], acc, signal);
        const g = await ops.alphaGate(png);
        if (g.ok) return png;
        f2 = g.why;
      }
      throw new Head3dError('quality', `no acceptable ${name} view`, false);
    };
    let [left, back] = await Promise.all([side('left'), side('back')]);
    const q = await this.critic([['F', front], ['L', left], ['K', back]], VIEWS_Q(req.earsId), acc, signal);
    const leftBad = q?.leftOk === false || q?.clothes === true, backBad = q?.backOk === false || q?.clothes === true;
    if (leftBad || backBad) {
      this.overCap(acc, 12);
      const why = String(q?.why ?? '').slice(0, 160);
      [left, back] = await Promise.all([leftBad ? side('left', `${why} The nose must point to the LEFT edge, a true 90-degree profile, keep the sunglasses and ears.`) : left, backBad ? side('back', `${why} Only the back of the head, no face, keep the ears.`) : back]);
    }
    // 3. the four clean views -> Tripo 4-view (faceLimit 20000), one call (the service may retry a provider failure once, inside the per-person cap)
    const v = await ops.cleanViews({ front, left, back });
    this.overCap(acc, 50);
    attempts++;
    const taskUUID = randomUUID();
    const first = await this.api([{ taskType: '3dInference', taskUUID, model: this.o.tripoModel, inputs: { images: ['front', 'left', 'back', 'right'].map((k) => this.uri(v[k as 'front'])) }, settings: { pbr: false, textureAlignment: 'original_image', faceLimit: 20000 }, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000, signal);
    const d = (first.data ?? []).find((x) => x.taskUUID === taskUUID && x.outputs?.files?.length) ?? (await this.poll(taskUUID, 'outputs', 160, signal));
    acc.usd += Number(d.cost ?? 0);
    const main = (d.outputs.files as Array<{ role?: string; url: string }>).find((x) => !x.role) ?? d.outputs.files[0];
    const rawGlb = await this.download(main.url, signal);
    return { rawGlb, frontView: frontWebp, yen: acc.usd * this.o.yenPerUsd, seconds: (Date.now() - t0) / 1000, route: 'figure-4view-tripo', attempts };
  }
}
