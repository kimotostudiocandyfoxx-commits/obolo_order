import { randomUUID } from 'node:crypto';
import { directPrompt, CRITIC_NO_PHOTO } from './prompt';
import { FigureError, type FigureGenerator, type FigureRequest, type FigureResult, type ImageOps } from './types';

/**
 * The REAL generator: Runware (GPT image 2.5 "sunburst" + the background cut + an optional Gemini critic), all through Runware, nothing
 * else. Never used unless FACE_PHOTO_ENABLED and LEGAL_GATE_L1_L12_PASSED are both true (the service checks that before it calls). It is
 * validated by the dispatch-only workflow `face-figure-lab.yml` on synthetic people (the key only exists as a GitHub secret).
 *
 * Privacy: the photo goes to Runware inside the request body of ONE generation call and is not written anywhere here; no log line, error
 * message or return value contains it (errors carry only the provider's status and error code text). The caller must configure the account
 * for no retention / no training (a contract term; legal item).
 */
export interface RunwareOptions {
  apiKey: string;
  ops: ImageOps;
  /** the approved robe chibi (design/style-ac/planetmini/d2/out/i2-uranus-gpt.webp) */
  robeRef: Buffer;
  model?: string;
  cutModel?: string;
  criticModel?: string;
  /** run the photo-less critic (about 0.5 yen); the free local gate always runs */
  critic?: boolean;
  /** yen per USD for the provider's cost fields (155 in the committed logs, 160 = the API's own default) */
  yenPerUsd?: number;
  /** hard cap on what ONE call to `generate` may spend (the first try + one re-roll) */
  userCapYen?: number;
  /** tries including the first (2 = one re-roll inside the adapter); the service never repeats beyond this */
  tries?: number;
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

const BASE = 'https://api.runware.ai/v1';

export class RunwareFigureGenerator implements FigureGenerator {
  readonly name = 'runware-direct';
  private readonly o: Required<Omit<RunwareOptions, 'apiKey' | 'ops' | 'robeRef' | 'fetch'>> & Pick<RunwareOptions, 'apiKey' | 'ops' | 'robeRef'>;
  private readonly f: typeof fetch;

  constructor(o: RunwareOptions) {
    if (!o.apiKey) throw new Error('RUNWARE_API_KEY is not set');
    this.f = o.fetch ?? fetch;
    this.o = {
      model: 'openai:gpt-image@2.5-sunburst',
      cutModel: 'runware:109@1',
      criticModel: 'google:gemini@3.8-flash',
      critic: true,
      yenPerUsd: 160,
      userCapYen: 12,
      tries: 2,
      baseUrl: BASE,
      timeoutMs: 240_000,
      ...o,
    };
  }

  private async api(body: unknown, ms: number, signal?: AbortSignal): Promise<{ data?: Array<Record<string, unknown>>; errors?: unknown[] }> {
    const res = await this.f(this.o.baseUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.o.apiKey}` },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms),
    });
    const j = (await res.json().catch(() => ({}))) as { data?: Array<Record<string, unknown>>; errors?: Array<{ code?: string; message?: string }> };
    const got = (j.data ?? []).some((d) => d.imageURL);
    if (j.errors?.length && !got) {
      // the provider's error code only: its message may echo a prompt fragment
      const code = String((j.errors[0] as { code?: string }).code ?? res.status);
      throw new FigureError('upstream', `provider error ${code}`, !/invalid|unsupported|content|moderat|policy|safety/i.test(code));
    }
    if (!res.ok && !got) throw new FigureError('upstream', `provider status ${res.status}`);
    return j;
  }

  private async poll(taskUUID: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
    for (let k = 0; k < 60; k++) {
      await new Promise((r) => setTimeout(r, 2500));
      const j = await this.api([{ taskType: 'getResponse', taskUUID }], 60_000, signal);
      const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
      if (d?.status === 'error') throw new FigureError('upstream', 'provider task failed');
      if (d?.imageURL) return d;
    }
    throw new FigureError('timeout', 'the provider took too long');
  }

  private async download(url: string, signal?: AbortSignal): Promise<Buffer> {
    const res = await this.f(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(120_000) });
    if (!res.ok) throw new FigureError('upstream', `download status ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }

  private uri = (b: Buffer, m = 'image/jpeg') => `data:${m};base64,${b.toString('base64')}`;

  /** one paid attempt: picture + cut. Returns the cut-out PNG and its cost in USD. */
  private async attempt(photoJpg: Buffer, robeJpg: Buffer, req: FigureRequest, fix: string, acc: { usd: number }, signal?: AbortSignal): Promise<Buffer> {
    const taskUUID = randomUUID();
    const j = await this.api(
      [{ taskType: 'imageInference', taskUUID, model: this.o.model, positivePrompt: directPrompt(req.earsId, fix), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [this.uri(photoJpg), this.uri(robeJpg)] }, settings: { quality: 'medium' } }],
      this.o.timeoutMs,
      signal,
    );
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL) ?? (await this.poll(taskUUID, signal));
    acc.usd += Number(d.cost ?? 0);
    const raw = await this.download(String(d.imageURL), signal);
    const jpg = await this.o.ops.toJpeg(raw);
    const t = randomUUID();
    const cj = await this.api([{ taskType: 'removeBackground', taskUUID: t, model: this.o.cutModel, inputImage: this.uri(jpg), outputType: 'URL', outputFormat: 'PNG', includeCost: true }], 120_000, signal);
    const cd = (cj.data ?? []).find((r) => r.imageURL) ?? (await this.poll(t, signal));
    acc.usd += Number(cd.cost ?? 0);
    return this.download(String(cd.imageURL), signal);
  }

  /** the photo-less critic (a few tenths of a yen): sees only the finished picture */
  private async critic(png: Buffer, signal?: AbortSignal): Promise<{ ok: boolean; why: string; usd: number }> {
    const jpg = await this.o.ops.small(png);
    const res = await this.f(`${this.o.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.o.apiKey}` },
      body: JSON.stringify({ model: this.o.criticModel, messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: this.uri(jpg) } }, { type: 'text', text: CRITIC_NO_PHOTO }] }], max_tokens: 1500 }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(180_000)]) : AbortSignal.timeout(180_000),
    });
    const j = (await res.json().catch(() => ({}))) as { choices?: Array<{ message?: { content?: string } }>; usage?: { cost?: number; prompt_tokens?: number; completion_tokens?: number }; cost?: number };
    const u = j.usage ?? {};
    const usd = Number(u.cost ?? j.cost ?? 0) || (((u.prompt_tokens ?? 0) * 0.5 + (u.completion_tokens ?? 0) * 3) / 1e6);
    const m = (j.choices?.[0]?.message?.content ?? '').match(/\{[\s\S]*\}/);
    // a critic that cannot answer does not block a picture that passed the free gate
    if (!m) return { ok: true, why: 'critic: no answer', usd };
    try {
      const a = JSON.parse(m[0]) as Record<string, unknown>;
      const ok = a.oneFigure === true && a.glassesOnEyes === true && a.ears === true && a.earCount === 2 && a.robe === true && a.extras !== true && a.photoreal !== true;
      const why = a.earCount !== 2 && a.earCount !== undefined ? `the head must have exactly TWO animal ears, one on each side, nothing in the middle of the head (counted ${String(a.earCount).slice(0, 3)})` : String(a.why ?? '').slice(0, 160);
      return { ok, why, usd };
    } catch {
      return { ok: true, why: 'critic: unreadable', usd };
    }
  }

  async generate(req: FigureRequest, opts: { signal?: AbortSignal } = {}): Promise<FigureResult> {
    const acc = { usd: 0 };
    try {
      return await this.run(req, opts, acc);
    } catch (e) {
      if (e instanceof FigureError) e.spentYen = acc.usd * this.o.yenPerUsd;
      throw e;
    }
  }

  private async run(req: FigureRequest, opts: { signal?: AbortSignal }, acc: { usd: number }): Promise<FigureResult> {
    const t0 = Date.now();
    const ops = this.o.ops;
    const photoJpg = await ops.photoForModel(req.photo);
    const robeJpg = await ops.flatSquare(this.o.robeRef);
    let fix = '';
    let last = 'no attempt';
    let lastCode: 'upstream' | 'timeout' | 'quality' = 'quality';
    for (let tr = 1; tr <= this.o.tries; tr++) {
      if (acc.usd * this.o.yenPerUsd + 6 > this.o.userCapYen && tr > 1) throw new FigureError('budget', 'the per-person cap was reached', false);
      try {
        const png = await this.attempt(photoJpg, robeJpg, req, fix, acc, opts.signal);
        const g = await ops.alphaGate(png);
        if (!g.ok) {
          last = g.why;
          lastCode = 'quality';
          fix = ` Fix from the last try: ${g.why}. One single standing figure, the whole body inside the picture.`;
          continue;
        }
        if (this.o.critic) {
          const c = await this.critic(png, opts.signal).catch(() => ({ ok: true, why: 'critic unavailable', usd: 0 }));
          acc.usd += c.usd;
          if (!c.ok) {
            last = `critic: ${c.why}`;
            lastCode = 'quality';
            fix = ` Fix from the last try: ${c.why}.`;
            continue;
          }
        }
        const files = await ops.finish(png);
        return { ...files, yen: acc.usd * this.o.yenPerUsd, seconds: (Date.now() - t0) / 1000, route: 'direct', attempts: tr };
      } catch (e) {
        if (e instanceof FigureError && !e.retryable) throw e;
        last = e instanceof FigureError ? e.message : 'unexpected error';
        lastCode = e instanceof FigureError && (e.code === 'upstream' || e.code === 'timeout') ? e.code : 'upstream';
      }
    }
    // a provider / timeout failure keeps its own code (the service may retry it once); only a rejected picture is a quality failure
    throw new FigureError(lastCode, `no acceptable figure after ${this.o.tries} tries (${last})`, lastCode !== 'quality');
  }
}
