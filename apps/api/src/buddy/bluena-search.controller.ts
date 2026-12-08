import { Body, Controller, HttpCode, Inject, Logger, Optional, Post, UseGuards } from '@nestjs/common';
import type { LlmProvider } from '@obolo/ai';
import { BluenaQuery, BluenaQueryBody, bluenaQueryPrompt, ruleBluenaQuery } from '@obolo/shared';
import { AuthGuard, UserId } from '../auth/auth.guard';
import { rateLimit } from '../common/rate-limit';
import { parseBody } from '../common/validate';
import type { KvStore } from '../infra/kv';
import { KV, SPELL_LLM } from '../infra/tokens';

/** the model's JSON (inside a ```json block or bare) → a checked filter, else null */
export function parseBluenaQuery(raw: string): BluenaQuery | null {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const r = BluenaQuery.safeParse(JSON.parse(m[0]));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/**
 * client 2026-12-08 — ask {bati} inside Bluena (shared/bluenaSearch.ts): the member's words → a small filter, by the
 * short-JSON model (Haiku first, the spell chain), the rules when it cannot. Only the words go to the model; the
 * matching is on the device. Cheap: one tiny call, cached for the same words a day.
 */
@Controller('buddy')
@UseGuards(AuthGuard)
export class BluenaSearchController {
  private readonly log = new Logger('BluenaSearch');
  constructor(
    @Inject(KV) private readonly kv: KvStore,
    @Optional() @Inject(SPELL_LLM) private readonly llm?: LlmProvider,
  ) {}

  @Post('bluena-query')
  @HttpCode(200)
  async query(@UserId() userId: string, @Body() body: unknown): Promise<{ query: BluenaQuery; by: 'model' | 'rules' }> {
    const { text } = parseBody(BluenaQueryBody, body);
    const rules = ruleBluenaQuery(text);
    await rateLimit(this.kv, `bluena-query:${userId}`, 60, 3600);
    const key = `bluena-query:${text}`;
    const cached = await this.kv.get(key).catch(() => null);
    if (cached) {
      const q = parseBluenaQuery(cached);
      if (q) return { query: q, by: 'model' };
    }
    if (!this.llm) return { query: rules, by: 'rules' };
    try {
      const raw = await Promise.race([
        this.llm.chat({ system: 'Answer with one JSON object only.', history: [{ role: 'user', text: bluenaQueryPrompt(text) }], maxOutputTokens: 160, json: true }),
        new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), 6000)),
      ]);
      const q = parseBluenaQuery(raw);
      if (!q) return { query: rules, by: 'rules' };
      await this.kv.set(key, JSON.stringify(q), 86_400).catch(() => undefined);
      return { query: q, by: 'model' };
    } catch (e) {
      this.log.warn(`model: ${String(e)}`);
      return { query: rules, by: 'rules' };
    }
  }
}
