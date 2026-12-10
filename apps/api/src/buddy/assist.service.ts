import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { ClaudeAssistBrain, CLAUDE_BUDDY_MODEL, LlmAssistBrain, runwareAnthropic, type AssistBrain, type LlmProvider } from '@obolo/ai';
import { BATI_ASSIST_DAILY, DACHI_TEXT_MAX, callNamesPerson, lineOf, resolveCall, ruleAct, showRuleAct, type AssistPersonIn, type BatiAct, type BatiAssistBody, type BatiAssistResponse, type ChatLang } from '@obolo/shared';

/** the language's name for the translator */
const LANG_EN: Record<ChatLang, string> = { en: 'English', ko: 'Korean', zh: 'Simplified Chinese', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', th: 'Thai', vi: 'Vietnamese', id: 'Indonesian', ja: 'natural casual Japanese' };
import { KV, LLM } from '../infra/tokens';
import { CONFIG, type AppConfig } from '../config';
import type { KvStore } from '../infra/kv';
import { Database } from '../db/db';
import { users } from '../db/schema';
import { isTester } from '../users/tester';
import { quotaDay } from './buddy.service';
import { dachiOf, notPersonHidden, viewerIsYoung } from '../common/child';
import { authorIsYoung, blockedWith } from '../planets/planet-home.service';

/** the brain is made here; tests hand their own in */
export const ASSIST_BRAIN = Symbol('ASSIST_BRAIN');

/** how many people Bati looks through beyond the screen (the member's dachi and 推し) */
export const ASSIST_REACH_MAX = 300;

/**
 * Which model picks the act. client 2026-12-08: Bati's own model (BATI_BRAIN, default Claude Haiku 5.5 through Runware —
 * tool use) unless BATI_ASSIST_MODEL names one: `gemini` = the ordinary chain answering as JSON (client 2026-12-07's
 * choice, kept as a switch), `claude` = Claude's tool use on Anthropic's own endpoint. Without the key a model needs,
 * the ordinary chain.
 */
export function assistBrainOf(
  cfg: Pick<AppConfig, 'ANTHROPIC_API_KEY' | 'ANTHROPIC_MODEL'> & { BATI_ASSIST_MODEL?: 'gemini' | 'claude'; BATI_BRAIN?: 'haiku-runware' | 'claude-direct' | 'gemini'; BATI_HAIKU_MODEL?: string; RUNWARE_API_KEY?: string; LOOK_RUNWARE_KEY?: string },
  llm?: LlmProvider,
): AssistBrain | null {
  const chain = llm && llm.name !== 'mock' ? new LlmAssistBrain(llm) : null;
  if (cfg.BATI_ASSIST_MODEL === 'gemini') return chain;
  const runware = cfg.RUNWARE_API_KEY || cfg.LOOK_RUNWARE_KEY;
  const wants = cfg.BATI_ASSIST_MODEL === 'claude' ? 'claude-direct' : (cfg.BATI_BRAIN ?? 'haiku-runware');
  if (wants === 'haiku-runware' && runware) {
    const model = cfg.BATI_HAIKU_MODEL || cfg.ANTHROPIC_MODEL || CLAUDE_BUDDY_MODEL;
    return new ClaudeAssistBrain('', model, runwareAnthropic(runware, 8_000));
  }
  if (wants !== 'gemini' && cfg.ANTHROPIC_API_KEY) return new ClaudeAssistBrain(cfg.ANTHROPIC_API_KEY, cfg.ANTHROPIC_MODEL || CLAUDE_BUDDY_MODEL);
  return chain;
}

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
  private readonly llm: LlmProvider | null;
  constructor(
    @Inject(CONFIG) private readonly cfg: AppConfig,
    @Inject(KV) private readonly kv: KvStore,
    private readonly db: Database,
    @Optional() @Inject(ASSIST_BRAIN) brain?: AssistBrain | null,
    /** the ordinary chain (Gemini): Bati's ears */
    @Optional() @Inject(LLM) llm?: LlmProvider,
  ) {
    this.brain = brain !== undefined ? brain : assistBrainOf(cfg, llm);
    this.llm = llm && llm.name !== 'mock' ? llm : null;
  }

  /**
   * client 2026-12-10 (「今言ったの英語にして送って」「これどういう意味？」): a line in another language — the ordinary chain
   * (cheap), the words only (no quotes, no notes). The words are not kept.
   */
  async translate(text: string, lang: ChatLang): Promise<string | null> {
    if (!this.llm) return null;
    const out = await this.llm.chat({
      system: `You translate one short chat message between friends (15-20 years old) into ${LANG_EN[lang]}. Keep the tone, slang and emoji. Answer with the translation only: no quotes, no notes, no romanization.`,
      history: [{ role: 'user', text }],
      temperature: 0.2,
      maxOutputTokens: 400,
    });
    const t = out.trim().replace(/^["「『]+|["」』]+$/g, '').trim();
    return t ? t.slice(0, DACHI_TEXT_MAX) : null;
  }

  /**
   * a talk's sending, made ready before the member sees it: words are asked first (「これで送る？」 送る / やめる), a
   * translation is made here (the talk's last lines come with the request). Anything else is as it was.
   */
  private async prepare(act: BatiAct, body: BatiAssistBody): Promise<{ act: BatiAct; say?: string } | { fail: string }> {
    if (act.kind !== 'show') return { act };
    const c = act.cmd;
    const confirm = (text: string, say: string) => ({
      act: { kind: 'ask' as const, choices: [{ label: '送る', act: { kind: 'show' as const, cmd: { do: 'say' as const, text, ok: true } } }, { label: 'やめる', act: { kind: 'show' as const, cmd: { do: 'cancel' as const } } }] },
      say,
    });
    if (c.do === 'say' && !c.ok) return confirm(c.text, `「${c.text}」\nこれで送る？`);
    if (c.do !== 'translate') return { act };
    const said = body.here.show?.said;
    const src = c.from === 'given' ? c.text : c.from === 'theirs' ? said?.theirs : said?.mine;
    if (!src?.trim()) return { fail: c.from === 'theirs' ? 'まだ訳せる言葉が届いてないみたい。' : '訳す言葉が見つからなかった。「」で言ってみて！' };
    const out = await this.translate(src, c.lang).catch((e) => {
      this.log.warn(`translate failed: ${String(e)}`);
      return null;
    });
    if (!out) return { fail: 'ごめん、うまく訳せなかった。もう一回言ってみて！' };
    if (c.send) return confirm(out, `「${out}」\nこれで送る？`);
    const shown = { ...c, out };
    return { act: { kind: 'show', cmd: shown }, say: lineOf({ kind: 'show', cmd: shown }).say };
  }

  /**
   * client 2026-12-07 (fix): the people Bati may take the member to beyond what the screen shows — their dachi and 推し
   * (the people whose places the app opens for them: planet-home person()), never anyone blocked either way or hidden,
   * and 推し only for a viewer who is not young and never a young maker who is not a dachi (as every home). Names and
   * readings only; nothing is kept.
   */
  async reachable(userId: string): Promise<AssistPersonIn[]> {
    const u = sql`u.id`;
    const r = (await this.db.read.execute(sql`
      SELECT u.id, u.display_name AS name, u.name_reading AS reading, (u.id IN (${dachiOf(userId)})) AS dachi
      FROM users u
      WHERE u.deleted_at IS NULL AND u.id <> ${userId}
        AND (u.id IN (${dachiOf(userId)})
          OR (u.id IN (SELECT f.followee_id FROM follows f WHERE f.follower_id = ${userId}) AND NOT ${viewerIsYoung(userId)} AND NOT ${authorIsYoung(u)}))
        AND ${notPersonHidden(userId, u)}
        AND NOT ${blockedWith(userId, u)}
      LIMIT ${ASSIST_REACH_MAX}`)) as unknown as { rows: { id: string; name: string; reading: string | null; dachi: boolean }[] };
    return r.rows
      .filter((x) => x.name)
      .map((x) => ({ id: String(x.id), name: x.name.slice(0, 60), ...(x.reading ? { reading: x.reading.slice(0, 60) } : {}), rel: x.dachi ? ('dachi' as const) : ('oshi' as const) }));
  }

  private dayKey(userId: string) {
    return `bati-assist:${userId}:${quotaDay()}`;
  }

  async assist(userId: string, body: BatiAssistBody): Promise<BatiAssistResponse> {
    const [u] = await this.db.read.select({ id: users.id, email: users.email, displayName: users.displayName }).from(users).where(eq(users.id, userId));
    const me = { id: userId, name: u?.displayName ?? '' };
    const tester = isTester(u ?? null, this.cfg);
    const ctx: { here: BatiAssistBody['here']; recent: string | null; people: readonly AssistPersonIn[]; me: { id: string; name: string } } = { here: body.here, recent: body.recent, people: body.people, me };
    const done = (act: BatiAct, by: BatiAssistResponse['by'], used?: number): BatiAssistResponse => ({
      act,
      ...lineOf(act, { here: body.here.planet, nowPlaying: body.here.nowPlaying, place: body.here.show?.place ?? null }),
      heard: body.text,
      by,
      ...(used !== undefined ? { usedToday: used, dailyCap: tester ? null : BATI_ASSIST_DAILY } : {}),
    });

    const tired = (used: number): BatiAssistResponse => ({ act: { kind: 'cannot' }, say: '今日はたくさん話したね。また明日、いっしょに行こう！', quick: 'tired', heard: body.text, by: 'rest', usedToday: used, dailyCap: BATI_ASSIST_DAILY });
    // client 2026-12-10: a talk's sending made ready (asked first; a translation made — that one is counted like a model call)
    const ready = async (act: BatiAct, by: BatiAssistResponse['by'], used?: number): Promise<BatiAssistResponse> => {
      if (act.kind === 'show' && act.cmd.do === 'translate' && used === undefined) {
        used = await this.kv.incr(this.dayKey(userId), 2 * 86400);
        if (!tester && used > BATI_ASSIST_DAILY) return tired(used);
      }
      const p = await this.prepare(act, body);
      if ('fail' in p) return { ...done({ kind: 'ask', choices: [] }, by, used), say: p.fail, quick: 'again' };
      const r = done(p.act, by, used);
      return p.say ? { ...r, say: p.say, quick: p.act.kind === 'ask' ? 'ask' : r.quick } : r;
    };

    // our own rules first: no model call, nothing counted (inside a show, its plain requests — the chips — first)
    const rule = showRuleAct(body.text, body.here.show) ?? ruleAct(body.text, { here: body.here.planet, people: body.people });
    if (rule) return ready(rule, 'rule');

    const used = await this.kv.incr(this.dayKey(userId), 2 * 86400);
    if (!tester && used > BATI_ASSIST_DAILY) return tired(used);
    if (!this.brain) return { ...done({ kind: 'cannot', later: true }, 'rest', used) };
    try {
      const picked = await this.brain.pick({ text: body.text, here: body.here.planet, viewing: !!body.here.viewing, playing: !!body.here.nowPlaying, show: body.here.show });
      if (!picked.call) return done({ kind: 'ask', choices: [] }, 'model', used);
      // a person named: the member's dachi and 推し join the screen's people, so anyone they can visit is found
      if (callNamesPerson(picked.call)) {
        const seen = new Set(body.people.map((p) => p.id));
        const more = (await this.reachable(userId).catch(() => [] as AssistPersonIn[])).filter((p) => !seen.has(p.id));
        if (more.length) ctx.people = [...body.people, ...more];
      }
      return await ready(resolveCall(picked.call, ctx), 'model', used);
    } catch (e) {
      this.log.warn(`assist failed: ${String(e)}`);
      return done({ kind: 'ask', choices: [] }, 'rest', used);
    }
  }
}
