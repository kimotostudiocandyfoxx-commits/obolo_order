import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { LlmProvider } from '@obolo/ai';
import { mergeFixPairs, readFixPairs, VOICE_FIX_AI_DAILY_CAP, VOICE_FIX_WORD_MAX, type VoiceFixAiBody, type VoiceFixAiResult, type VoiceFixPair } from '@obolo/shared';
import { eq } from 'drizzle-orm';
import { apiError } from '../common/errors';
import { rateLimit } from '../common/rate-limit';
import { Database } from '../db/db';
import { users } from '../db/schema';
import type { KvStore } from '../infra/kv';
import { BUDDY_LLM, KV, LLM } from '../infra/tokens';
import { accessDay } from '../wallet/access.service';

/** where the member's learned mendings are kept (users.onboarding_json, a JSON string, like dj_booth) */
export const VOICE_FIX_KEY = 'voice_fix';
export const VOICE_FIX_CAP_WORDS = '今日のAIなおしはここまで。あしたまた使えるよ';

/**
 * Client 2026-12-10 (shared/voiceFix.ts): the mic's mendings.
 *
 *  pairs / save — what the member mended once (heard → chosen), kept with the member so a new phone knows it too;
 *                 the device's list and this one are merged (the later choice wins), at most VOICE_FIX_PAIRS_MAX.
 *  ai           — only when the member asks (「もっと候補」 / 「AIでなおす」): one small Haiku call, at most
 *                 VOICE_FIX_AI_DAILY_CAP a day, never charged in mana. The words are never written to the logs.
 */
@Injectable()
export class VoiceFixService {
  private readonly log = new Logger('VoiceFix');

  constructor(
    private readonly db: Database,
    @Inject(KV) private readonly kv: KvStore,
    @Optional() @Inject(BUDDY_LLM) private readonly haiku?: LlmProvider,
    @Optional() @Inject(LLM) private readonly llm?: LlmProvider,
  ) {}

  protected async kept(userId: string): Promise<Record<string, string>> {
    const [u] = await this.db.read.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).limit(1);
    if (!u) throw apiError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User not found');
    return (u.j ?? {}) as Record<string, string>;
  }

  protected async keep(userId: string, key: string, value: string): Promise<void> {
    const [u] = await this.db.write.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).limit(1);
    const json = { ...((u?.j ?? {}) as Record<string, string>), [key]: value };
    await this.db.write.update(users).set({ onboardingJson: json, updatedAt: new Date() }).where(eq(users.id, userId));
  }

  async pairs(userId: string): Promise<{ pairs: VoiceFixPair[] }> {
    return { pairs: readFixPairs((await this.kept(userId))[VOICE_FIX_KEY]) };
  }

  async save(userId: string, given: VoiceFixPair[]): Promise<{ pairs: VoiceFixPair[] }> {
    const merged = mergeFixPairs(readFixPairs((await this.kept(userId))[VOICE_FIX_KEY]), readFixPairs(given));
    await this.keep(userId, VOICE_FIX_KEY, JSON.stringify(merged));
    return { pairs: merged };
  }

  /** counts one AI mending of today; past the cap a calm 429 */
  async countToday(userId: string, now = new Date()): Promise<number> {
    const n = await this.kv.incr(`voice-fix-ai:${userId}:${accessDay(now)}`, 2 * 86400);
    if (n > VOICE_FIX_AI_DAILY_CAP) throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'VOICE_FIX_CAP', VOICE_FIX_CAP_WORDS);
    return VOICE_FIX_AI_DAILY_CAP - n;
  }

  async ai(userId: string, body: VoiceFixAiBody): Promise<VoiceFixAiResult> {
    await rateLimit(this.kv, `voice-fix-ai:${userId}`, 8, 60);
    const llm = this.haiku ?? this.llm;
    if (!llm) throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'AI_OFF', 'AI is not available');
    const left = await this.countToday(userId);
    const text = body.text.trim();
    if (body.mode === 'word') {
      const word = (body.word ?? '').trim();
      const raw = await this.ask(llm, WORD_SYSTEM, `文: ${text}\n単語: ${word}`);
      const list = Array.isArray(raw?.c) ? (raw.c as unknown[]) : [];
      const candidates = [...new Set(list.filter((s): s is string => typeof s === 'string').map((s) => s.trim()).filter((s) => s && s !== word && s.length <= VOICE_FIX_WORD_MAX))].slice(0, 6);
      this.log.log(`word: ${candidates.length} candidates (${word.length} chars)`);
      return { mode: 'word', candidates, left };
    }
    const raw = await this.ask(llm, SENTENCE_SYSTEM, text);
    const out = typeof raw?.t === 'string' ? raw.t.trim() : '';
    // a mending, not a rewrite: an answer far from the length heard is not taken
    const fixed = out && out.length <= text.length * 1.5 + 8 && out.length >= text.length * 0.5 ? out : text;
    this.log.log(`sentence: ${text.length} → ${fixed.length} chars${fixed === text ? ' (unchanged)' : ''}`);
    return { mode: 'sentence', text: fixed, left };
  }

  private async ask(llm: LlmProvider, system: string, said: string): Promise<Record<string, unknown> | null> {
    try {
      const a = await llm.chat({ system, history: [{ role: 'user', text: said }], temperature: 0.2, maxOutputTokens: 300, json: true });
      const m = /\{[\s\S]*\}/.exec(a);
      return m ? (JSON.parse(m[0]) as Record<string, unknown>) : null;
    } catch (e) {
      // the error only (never the words)
      this.log.warn(`ai failed: ${e instanceof Error ? e.name : 'error'}`);
      throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'AI_FAILED', 'Could not mend just now');
    }
  }
}

const COMMON = 'あなたはスマホの音声入力（日本語）の誤変換を直す係です。アプリ固有の言葉: KIMORIN⭐︎, MIKIE⭐︎DRILL, MISAKO⭐︎, コロリン, ブルーナ, ダチ, バティ, オボロ, スペル, マナ。';
const WORD_SYSTEM = `${COMMON}文の中の「単語」は聞き間違いかもしれません。文脈に合う別の書き方（同音異義語・カタカナ・ひらがな・近い音の言葉）を、ありそうな順に最大6つ。JSONだけで答える: {"c":["候補1","候補2"]}`;
const SENTENCE_SYSTEM = `${COMMON}次の文の誤変換だけを直してください。言い回し・語尾・内容は変えない。足さない、削らない。直す所がなければそのまま。JSONだけで答える: {"t":"直した文"}`;
