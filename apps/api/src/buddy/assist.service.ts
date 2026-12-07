import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { ClaudeAssistBrain, CLAUDE_BUDDY_MODEL, LlmAssistBrain, type AssistBrain, type LlmProvider } from '@obolo/ai';
import { BATI_ASSIST_DAILY, lineOf, resolveCall, ruleAct, type BatiAct, type BatiAssistBody, type BatiAssistResponse } from '@obolo/shared';
import { KV, LLM } from '../infra/tokens';
import { CONFIG, type AppConfig } from '../config';
import type { KvStore } from '../infra/kv';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { isTester } from '../users/tester';
import { quotaDay } from './buddy.service';

/** the brain is made here (only with the Claude key); tests hand their own in */
export const ASSIST_BRAIN = Symbol('ASSIST_BRAIN');

/**
 * バティに話すだけで, phase 1 (docs/bati-assistant/phase0.md): what the member said → one act the app runs. Our own rules
 * answer the plainest requests (back, a planet alone) without a model call; everything else is Claude's pick from the
 * fixed list (packages/ai batiAssist; without the Claude key, the ordinary chain answering as JSON), checked and resolved by @obolo/shared resolveCall — names matched against the
 * people the member's screen knows. Bati's line is always ours (lineOf). The words are not kept: nothing is written to
 * the database, and the voice never reaches the server (the phone's recogniser; the recorder's dictation keeps nothing).
 * A member may ask BATI_ASSIST_DAILY times a day (testers: no limit); the model's cost is booked as 'assist'
 * (cost-scope: /buddy/assist).
 */
@Injectable()
export class AssistService {
  private readonly log = new Logger('Assist');
  private readonly brain: AssistBrain | null;
  constructor(
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Inject(KV) private readonly kv: KvStore,
    private readonly db: Database,
    @Optional() @Inject(ASSIST_BRAIN) brain?: AssistBrain | null,
    /** the ordinary chain (Gemini), while the Claude key is not stored */
    @Optional() @Inject(LLM) llm?: LlmProvider,
  ) {
    this.brain =
      brain !== undefined
        ? brain
        : cfg.ANTHROPIC_API_KEY
          ? new ClaudeAssistBrain(cfg.ANTHROPIC_API_KEY, cfg.ANTHROPIC_MODEL || CLAUDE_BUDDY_MODEL)
          : llm && llm.name !== 'mock'
            ? new LlmAssistBrain(llm)
            : null;
  }

  private dayKey(userId: string) {
    return `bati-assist:${userId}:${quotaDay()}`;
  }

  async assist(userId: string, body: BatiAssistBody): Promise<BatiAssistResponse> {
    const [u] = await this.db.read.select({ id: users.id, email: users.email, displayName: users.displayName }).from(users).where(eq(users.id, userId));
    const me = { id: userId, name: u?.displayName ?? '' };
    const tester = isTester(u ?? null, this.cfg);
    const ctx = { here: body.here, recent: body.recent, people: body.people, me };
    const done = (act: BatiAct, by: BatiAssistResponse['by'], used?: number): BatiAssistResponse => ({
      act,
      ...lineOf(act, { here: body.here.planet, nowPlaying: body.here.nowPlaying }),
      heard: body.text,
      by,
      ...(used !== undefined ? { usedToday: used, dailyCap: tester ? null : BATI_ASSIST_DAILY } : {}),
    });

    // our own rules first: no model call, nothing counted
    const rule = ruleAct(body.text);
    if (rule) return done(rule, 'rule');

    const used = await this.kv.incr(this.dayKey(userId), 2 * 86400);
    if (!tester && used > BATI_ASSIST_DAILY) {
      return { act: { kind: 'cannot' }, say: '今日はたくさん話したね。また明日、いっしょに行こう！', quick: 'tired', heard: body.text, by: 'rest', usedToday: used, dailyCap: BATI_ASSIST_DAILY };
    }
    if (!this.brain) return { ...done({ kind: 'cannot', later: true }, 'rest', used) };
    try {
      const picked = await this.brain.pick({ text: body.text, here: body.here.planet, viewing: !!body.here.viewing, playing: !!body.here.nowPlaying });
      if (!picked.call) return done({ kind: 'ask', choices: [] }, 'model', used);
      return done(resolveCall(picked.call, ctx), 'model', used);
    } catch (e) {
      this.log.warn(`assist failed: ${String(e)}`);
      return done({ kind: 'ask', choices: [] }, 'rest', used);
    }
  }
}
