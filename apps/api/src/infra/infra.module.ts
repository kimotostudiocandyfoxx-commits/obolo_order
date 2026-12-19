import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { createBackgroundRemover, createBuddyLlm, createPictureProvider, createLlm, createTaskLlm, elevenStt, LlmProvider } from '@obolo/ai';
import { AppConfig, artModelOf, CONFIG, gameFullOf, loadConfig, makeSetupOf, runwareTextKeyOf } from '../config';
import { Database } from '../db/db';
import { BATI2_AC_MODEL, BATI2_BASE_MODEL, BATI_AC_MODEL, BATI_BIRTH_MODEL, LOOK_GACHA_MODEL, LOOK_GACHA_SIZE, LOOK_STEP_MODEL, MARS_RIDER_MODEL, MARS_RIDER_SIZE, AC_PERSONA_MODEL, AC_PERSONA_SIZE, MERCURY_SHIP_MODEL, MERCURY_SHIP_SIZE, MV_POSE_MODEL, MV_POSE_SIZE } from '@obolo/shared';
import { P7_HEAD_MODEL, P7_SWAP_MODEL } from '../look/p7/prompts';
import { createEmailSender } from './email';
import { createKv, KvStore } from './kv';
import { BullQueue, CloudTasksQueue, InlineQueue, JobQueue } from './queue';
import { BATI2_AC_IMAGES, BATI2_BASE_IMAGES, BATI_AC_IMAGES, BATI_BIRTH_IMAGES, LOOK_GACHA_IMAGES, LOOK_STEP_IMAGES, BATI_IMAGES, BUDDY_LLM, CUTOUT_MODEL, EMAIL, GAME_CHEAP_LLM, GAME_LLM, GAME_TRIAL_LLM, IMAGES, KORORIN_IMAGES, KV, LLM, LOOK_IMAGES, LYRICS_LLM, MARS_RIDER_IMAGES, AC_PERSONA_IMAGES, P7_FACE_IMAGES, P7_HEAD_IMAGES, P7_SWAP_IMAGES, HEAD3D_IMAGES, MERCURY_SHIP_IMAGES, MV_POSE_IMAGES, NOVEL_LLM, PLANET_CHIBI_IMAGES, QUEUE, SATURN_BALL_IMAGES, SATURN_CHIBI_IMAGES, SPELL_LLM } from './tokens';

/** R17: one picture use's painter, logged with its model */
/**
 * Client 2026-12-08 (the mic-first talk): speech → words on ElevenLabs Scribe first, the chain's own transcribe
 * (Gemini audio — no Runware route) behind it. No key: the chain as it was.
 */
export function withScribe(llm: LlmProvider, key: string | undefined, log: Pick<Logger, 'warn'>, f: typeof fetch = fetch): LlmProvider {
  if (!key) return llm;
  const base = llm.transcribe?.bind(llm);
  const transcribe = async (audio: Buffer, mime: string): Promise<string> => {
    try {
      // client 2026-12-09: Japanese named, not guessed — a short take left to auto-detect came back with no words
      return await elevenStt(key, { audio, mime, languageCode: 'ja' }, f);
    } catch (e) {
      if (!base) throw e;
      log.warn(`Scribe failed, the chain hears it: ${String(e).slice(0, 160)}`);
      return base(audio, mime);
    }
  };
  return new Proxy(llm, { get: (t, p, r) => (p === 'transcribe' ? transcribe : Reflect.get(t, p, r)) });
}

function picture(use: string, model: string, c: AppConfig, size: number | readonly [number, number] = 1024, quality: 'medium' | 'high' = 'medium') {
  const p = createPictureProvider(model, { runwareKey: c.LOOK_RUNWARE_KEY, geminiApiKey: c.GEMINI_API_KEY }, size, quality);
  new Logger('Images').log(`${use}: ${p.name} (${model}${typeof size === 'number' ? '' : `, ${size[0]}×${size[1]}`})`);
  return p;
}

/** R17: one game tier's chain */
function gameChain(what: string, spec: string, c: AppConfig): LlmProvider {
  const log = new Logger('LLM');
  const llm = createTaskLlm(spec, { geminiApiKey: c.GEMINI_API_KEY, anthropicApiKey: c.ANTHROPIC_API_KEY, openaiApiKey: c.OPENAI_API_KEY, runwareApiKey: runwareTextKeyOf(c) }, { timeoutMs: c.GAME_MODEL_TIMEOUT_MS, onError: (p, e) => log.warn(`${what}: ${p} failed, next: ${String(e)}`) });
  log.log(`${what} chain: ${llm.name}`);
  return llm;
}

@Global()
@Module({
  providers: [
    { provide: CONFIG, useFactory: loadConfig },
    { provide: Database, inject: [CONFIG], useFactory: (c: AppConfig) => new Database(c) },
    { provide: KV, inject: [CONFIG], useFactory: (c: AppConfig) => createKv(c.REDIS_URL) },
    {
      provide: QUEUE,
      inject: [CONFIG],
      useFactory: (c: AppConfig): JobQueue => {
        if (c.QUEUE_DRIVER === 'bullmq') {
          if (!c.REDIS_URL) throw new Error('QUEUE_DRIVER=bullmq requires REDIS_URL');
          return new BullQueue(c.REDIS_URL);
        }
        if (c.QUEUE_DRIVER === 'cloudtasks') {
          if (!c.CLOUD_TASKS_QUEUE || !c.JOBS_TARGET_URL || !c.JOBS_INVOKER_SA) throw new Error('QUEUE_DRIVER=cloudtasks requires CLOUD_TASKS_QUEUE, JOBS_TARGET_URL and JOBS_INVOKER_SA');
          // the task waits as long as a request may run on Cloud Run (deploy --timeout=900)
          return new CloudTasksQueue({ queue: c.CLOUD_TASKS_QUEUE, target: c.JOBS_TARGET_URL, invoker: c.JOBS_INVOKER_SA, deadlineSeconds: 900 });
        }
        return new InlineQueue();
      },
    },
    { provide: EMAIL, inject: [CONFIG], useFactory: createEmailSender },
    // R17 (client 2026-11-25: cheaper pictures): each picture use on its own model (a Runware AIR id or a Gemini image
    // model), the defaults R16's until the client picks from the comparison (runware-art-test.yml)
    { provide: IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('art', artModelOf(c), c) },
    { provide: LOOK_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('look', makeSetupOf(c).lookModel, c) },
    { provide: BATI_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('bati', makeSetupOf(c).batiModel, c) },
    // client 2026-11-27: fixed models, one constant each (packages/shared lookSteps.ts)
    { provide: LOOK_STEP_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('look step', LOOK_STEP_MODEL, c) },
    { provide: BATI_BIRTH_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('bati birth', BATI_BIRTH_MODEL, c) },
    // client 2026-12-11 (AC world style, behind BATI_LOOK / a tester's own switch): the AC births' painters
    { provide: BATI_AC_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('bati birth ac', BATI_AC_MODEL, c) },
    { provide: BATI2_AC_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('bati2 birth ac', BATI2_AC_MODEL, c) },
    { provide: BATI2_BASE_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('bati2 species base', BATI2_BASE_MODEL, c) },
    { provide: LOOK_GACHA_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('look gacha', LOOK_GACHA_MODEL, c, LOOK_GACHA_SIZE) },
    // M-R398: the Saturn MV's pose pictures of a member's persona (FLUX.2 klein 4B since client 2026-12-04, 9:16)
    { provide: MV_POSE_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('mv pose', MV_POSE_MODEL, c, MV_POSE_SIZE) },
    // client 2026-12-04 (水星の船): a member's own ship, the catalog ship with them DJing on it (Seedream 5.0 Flash, 3:4)
    { provide: MERCURY_SHIP_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('mercury ship', MERCURY_SHIP_MODEL, c, MERCURY_SHIP_SIZE) },
    // client 2026-12-05 (水星のホーム): a member's home mini, their player ship's mini repainted with them DJing (klein)
    // client 2026-12-06 (火星を GPT で): a member's Mars rider — them on a thin glowing disc (GPT-Image-2.5 Sunburst, 2:3)
    { provide: MARS_RIDER_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('mars rider', MARS_RIDER_MODEL, c, MARS_RIDER_SIZE) },
    { provide: AC_PERSONA_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('ac persona', AC_PERSONA_MODEL, c, AC_PERSONA_SIZE) },
    // client 2026-12-13 (persona v7): only with the Runware key (no stand-in painter: the old look flow stays)
    { provide: P7_HEAD_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => (c.LOOK_RUNWARE_KEY ? picture('persona7 head', P7_HEAD_MODEL, c, 1024, 'high') : null) },
    { provide: P7_SWAP_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => (c.LOOK_RUNWARE_KEY ? picture('persona7 swap', P7_SWAP_MODEL, c, [1024, 1536]) : null) },
    { provide: P7_FACE_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => (c.LOOK_RUNWARE_KEY ? picture('persona7 face item', P7_SWAP_MODEL, c, 1024) : null) },
    // 2026-12-19 (user-head-pipeline.md): the 3D head's chibi views, only with the Runware key
    { provide: HEAD3D_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => (c.LOOK_RUNWARE_KEY ? picture('head3d chibi', P7_HEAD_MODEL, c, 1024, 'medium') : null) },
    { provide: KORORIN_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('kororin', makeSetupOf(c).kororinModel, c) },
    { provide: SATURN_CHIBI_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('saturn chibi', makeSetupOf(c).saturnChibiModel, c) },
    { provide: SATURN_BALL_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('saturn ball', makeSetupOf(c).saturnBallModel, c) },
    { provide: PLANET_CHIBI_IMAGES, inject: [CONFIG], useFactory: (c: AppConfig) => picture('planet chibi', makeSetupOf(c).planetChibiModel, c) },
    {
      provide: CUTOUT_MODEL,
      inject: [CONFIG],
      useFactory: (c: AppConfig) => {
        const m = createBackgroundRemover(c.CUTOUT_MODEL, { runwareKey: c.LOOK_RUNWARE_KEY });
        new Logger('Images').log(`cut-out model: ${m?.name ?? 'none'}`);
        return m;
      },
    },
    {
      provide: LLM,
      inject: [CONFIG],
      useFactory: (c: AppConfig): LlmProvider => {
        const log = new Logger('LLM');
        const llm = createLlm({
          geminiApiKey: c.GEMINI_API_KEY,
          geminiModel: c.GEMINI_MODEL,
          openaiApiKey: c.OPENAI_API_KEY,
          openaiModel: c.OPENAI_MODEL,
          runwareApiKey: runwareTextKeyOf(c),
          runwareGeminiModel: c.RUNWARE_GEMINI_MODEL,
          onError: (p, e) => log.warn(`${p} failed, falling back: ${String(e)}`),
        });
        log.log(`provider chain: ${llm.name}`);
        return withScribe(llm, c.ELEVENLABS_API_KEY, log);
      },
    },
    {
      provide: BUDDY_LLM,
      inject: [CONFIG],
      useFactory: (c: AppConfig): LlmProvider => {
        const log = new Logger('LLM');
        const llm = createBuddyLlm({
          anthropicApiKey: c.ANTHROPIC_API_KEY,
          anthropicModel: c.ANTHROPIC_MODEL,
          geminiApiKey: c.GEMINI_API_KEY,
          geminiModel: c.GEMINI_MODEL,
          openaiApiKey: c.OPENAI_API_KEY,
          openaiModel: c.OPENAI_MODEL,
          runwareApiKey: runwareTextKeyOf(c),
          runwareGeminiModel: c.RUNWARE_GEMINI_MODEL,
          batiBrain: c.BATI_BRAIN,
          haikuModel: c.BATI_HAIKU_MODEL,
          onError: (p, e) => log.warn(`Bati: ${p} failed, falling back: ${String(e)}`),
        });
        log.log(`Bati chain: ${llm.name}`);
        return llm;
      },
    },
    // client 2026-11-25: a book's chapters and a game's code, each on its own model chain (NOVEL_MODEL / GAME_MODEL)
    {
      provide: NOVEL_LLM,
      inject: [CONFIG],
      useFactory: (c: AppConfig): LlmProvider => {
        const log = new Logger('LLM');
        const llm = createTaskLlm(c.NOVEL_MODEL, { geminiApiKey: c.GEMINI_API_KEY, anthropicApiKey: c.ANTHROPIC_API_KEY, openaiApiKey: c.OPENAI_API_KEY, runwareApiKey: runwareTextKeyOf(c) }, { timeoutMs: c.NOVEL_MODEL_TIMEOUT_MS, onError: (p, e) => log.warn(`novel: ${p} failed, next: ${String(e)}`) });
        log.log(`novel chain: ${llm.name}`);
        return llm;
      },
    },
    // R13: a song's lyrics with metatags (LYRICS_MODEL)
    {
      provide: LYRICS_LLM,
      inject: [CONFIG],
      useFactory: (c: AppConfig): LlmProvider => {
        const log = new Logger('LLM');
        const llm = createTaskLlm(c.LYRICS_MODEL, { geminiApiKey: c.GEMINI_API_KEY, anthropicApiKey: c.ANTHROPIC_API_KEY, openaiApiKey: c.OPENAI_API_KEY, runwareApiKey: runwareTextKeyOf(c) }, { timeoutMs: c.LYRICS_MODEL_TIMEOUT_MS, onError: (p, e) => log.warn(`lyrics: ${p} failed, next: ${String(e)}`) });
        log.log(`lyrics chain: ${llm.name}`);
        return llm;
      },
    },
    // R14: every spell is built by the model first (SPELL_MODEL)
    {
      provide: SPELL_LLM,
      inject: [CONFIG],
      useFactory: (c: AppConfig): LlmProvider => {
        const log = new Logger('LLM');
        const llm = createTaskLlm(c.SPELL_MODEL, { geminiApiKey: c.GEMINI_API_KEY, anthropicApiKey: c.ANTHROPIC_API_KEY, openaiApiKey: c.OPENAI_API_KEY, runwareApiKey: runwareTextKeyOf(c) }, { timeoutMs: c.SPELL_MODEL_TIMEOUT_MS, onError: (p, e) => log.warn(`spell: ${p} failed, next: ${String(e)}`) });
        log.log(`spell chain: ${llm.name}`);
        return llm;
      },
    },
    // R17: the game tiers (GAME_MODEL_FULL / _CHEAP / _TRIAL)
    { provide: GAME_LLM, inject: [CONFIG], useFactory: (c: AppConfig) => gameChain('game (full)', gameFullOf(c), c) },
    { provide: GAME_CHEAP_LLM, inject: [CONFIG], useFactory: (c: AppConfig) => gameChain('game (cheap)', makeSetupOf(c).gameCheapModel, c) },
    { provide: GAME_TRIAL_LLM, inject: [CONFIG], useFactory: (c: AppConfig) => gameChain('game (trial)', makeSetupOf(c).gameTrialModel, c) },
  ],
  exports: [CONFIG, Database, KV, QUEUE, EMAIL, LLM, BUDDY_LLM, NOVEL_LLM, GAME_LLM, GAME_CHEAP_LLM, GAME_TRIAL_LLM, LYRICS_LLM, SPELL_LLM, IMAGES, LOOK_IMAGES, BATI_IMAGES, LOOK_STEP_IMAGES, LOOK_GACHA_IMAGES, BATI_BIRTH_IMAGES, BATI_AC_IMAGES, BATI2_AC_IMAGES, BATI2_BASE_IMAGES, KORORIN_IMAGES, SATURN_CHIBI_IMAGES, SATURN_BALL_IMAGES, PLANET_CHIBI_IMAGES, MV_POSE_IMAGES, MERCURY_SHIP_IMAGES, MARS_RIDER_IMAGES, AC_PERSONA_IMAGES, P7_FACE_IMAGES, P7_HEAD_IMAGES, P7_SWAP_IMAGES, HEAD3D_IMAGES, CUTOUT_MODEL],
})
export class InfraModule implements OnApplicationShutdown {
  constructor(
    private readonly db: Database,
    @Inject(KV) private readonly kv: KvStore,
    @Inject(QUEUE) private readonly queue: JobQueue,
  ) {}
  async onApplicationShutdown() {
    await Promise.allSettled([this.queue.close(), this.kv.close(), this.db.close()]);
  }
}
