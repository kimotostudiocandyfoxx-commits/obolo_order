import { randomUUID } from 'node:crypto';
import { FigureError, type ImageOps } from './types';
import type { RobeOps, RobeRepainter } from './robeService';
import type { Rgba } from './robeRepaint';

const WORDS: Record<string, string> = { sakura: 'soft sakura pink', coral: 'soft coral orange-pink', tamago: 'soft egg yellow', wakaba: 'soft fresh green', mint: 'soft mint green', sky: 'soft sky blue', fuji: 'soft wisteria purple', ruri: 'deep lapis blue' };
export const repaintPrompt = (color: string, style: string): string => {
  const w = WORDS[color] ?? color;
  return `The reference picture is a finished chibi character. Redraw EXACTLY the same picture (same pose, same face, skin, hair, sunglasses, animal ears, hands, trousers, boots, same painting style, same framing, same white background) with ONLY the red hooded robe repainted: ` + (style === 'whitish'
    ? `the robe becomes a warm cream-white robe lightly tinted ${w}, with the pattern trim, the round clasp and the two tassels painted in ${w} (the trim a little deeper than the robe)`
    : `the robe becomes a ${w} robe, with the pattern trim in a light tint of the same colour (almost white) and the round clasp and tassels in a deeper ${w}`) + `. Keep the robe's folds, shading, texture and the trim's pattern exactly where they are; do not change anything that is not the robe, the trim, the clasp or the tassels. No text, no frame, no extra objects.`;
};

/** the REAL repainter: Runware, the same GPT image model as the figure (one picture, medium quality, about 3.4 yen). Validated by the dispatch-only lab workflow (script=recolour) on synthetic figures. */
export class RunwareRobeRepainter implements RobeRepainter {
  readonly name = 'runware-gpt-image';
  constructor(private readonly o: { apiKey: string; ops: ImageOps; yenPerUsd?: number; model?: string; baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number }) {
    if (!o.apiKey) throw new Error('RUNWARE_API_KEY is not set');
  }
  async repaint(figure: Buffer, color: string, style: string, opts: { signal?: AbortSignal } = {}): Promise<{ image: Buffer; yen: number; seconds: number }> {
    const t0 = Date.now(), f = this.o.fetch ?? fetch, task = randomUUID(), ms = this.o.timeoutMs ?? 240_000;
    const ref = await this.o.ops.flatSquare(figure);
    const body = [{ taskType: 'imageInference', taskUUID: task, model: this.o.model ?? 'openai:gpt-image@2.5-sunburst', positivePrompt: repaintPrompt(color, style), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [`data:image/jpeg;base64,${ref.toString('base64')}`] }, settings: { quality: 'medium' } }];
    const call = async (b: unknown, t: number) => {
      const res = await f(this.o.baseUrl ?? 'https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${this.o.apiKey}` }, body: JSON.stringify(b), signal: opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(t)]) : AbortSignal.timeout(t) });
      const j = (await res.json().catch(() => ({}))) as { data?: Array<Record<string, unknown>>; errors?: Array<{ code?: string }> };
      if (j.errors?.length && !(j.data ?? []).some((d) => d.imageURL)) throw new FigureError('upstream', `provider error ${String(j.errors[0]?.code ?? res.status)}`);
      return j;
    };
    let d = ((await call(body, ms)).data ?? []).find((r) => r.taskUUID === task && r.imageURL);
    for (let k = 0; !d && k < 60; k++) { await new Promise((r) => setTimeout(r, 2500)); d = ((await call([{ taskType: 'getResponse', taskUUID: task }], 60_000)).data ?? []).find((r) => r.taskUUID === task && r.imageURL); }
    if (!d) throw new FigureError('timeout', 'no picture came back');
    const img = Buffer.from(await (await f(String(d.imageURL), { signal: opts.signal })).arrayBuffer());
    return { image: img, yen: Number(d.cost ?? 0.022) * (this.o.yenPerUsd ?? 160), seconds: (Date.now() - t0) / 1000 };
  }
}

/** the decode / encode the compositor needs, over `sharp` */
export function sharpRobeOps(sharp: (input?: unknown, opts?: unknown) => any): RobeOps {
  return {
    async decode(buf: Buffer, w?: number, h?: number): Promise<Rgba> {
      const s = sharp(buf).ensureAlpha().resize(w && h ? { width: w, height: h, fit: 'fill' } : { width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true });
      const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
      return { data: new Uint8Array(data), width: info.width, height: info.height };
    },
    async encodeWebp(rgba, w, h) { return sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 90, alphaQuality: 95 }).toBuffer(); },
  };
}
