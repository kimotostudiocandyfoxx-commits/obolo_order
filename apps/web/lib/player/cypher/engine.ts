import { audioCtx, unlockAudio } from '@/lib/onboarding/audio';
import { showBus } from '@/lib/player/showBus';
import { MUTE_KEY } from '@/lib/planetTemplate/sound';
import { primeMedia } from '@/lib/player/mediaPool';
import { sfxGain } from '@/lib/sfxVolume';
import { synthBeat } from './beats';
import { SCALES, stretch, type Stereo, type VoicePreset } from './dsp';
import { processTake, type TakeJob, type TakeReady } from './fx';
import { barSeconds, beatSeconds, dealVoices, downbeatOf, loopOf, rootHz, type CypherMode } from './modes';
import { handoffFrom, introOf, lastEntry, placePerson, saidAt, type Placed } from './plan';
import { CYPHER_SFX, type CypherSfx } from './sfxTable';

/**
 * Saturn サイファーモード's player (client 2026-12-07). One AudioContext clock for everything, so the beat and the
 * voices can never drift apart:
 *  - the beat: one buffer source, the intro played once, then `loop` over the loop bars (sample-exact)
 *  - each voice: fetched + decoded once, its phrases found (plan.ts), run through the mode's voice (dsp.ts) once per
 *    mode, then every phrase is its own buffer source started at `t0 + phrase.at` on the beat
 *  - a scheduler (every 60 ms, looking 2.5 s ahead) lays the next person on the bar after the last one finished, so a
 *    tap on another kororin (or ←/→) can cancel what was laid ahead and jump
 *  - the screen reads `state(now)` each frame; `now` is the audio clock minus the output latency, so the kororins hop on
 *    the beat you hear, not the one being computed
 * Started from the mode tap (iPhone: the context is resumed inside that tap; primeMedia as everywhere else).
 */

export interface CypherSinger {
  id: string;
  name: string;
  /** their Saturn voice (the kororin's take) */
  url: string | null;
}

interface Ready {
  stereo: Stereo;
  phrases: { from: number; to: number }[];
  voiced: number[];
  curves: number[][];
}

interface Scheduled {
  who: number;
  placed: Placed[];
  /** each placed phrase's index among the take's own phrases */
  idx: number[];
  start: number;
  end: number;
  sources: AudioBufferSourceNode[];
}

export interface CypherState {
  /** beat time since the start (seconds), < 0 before it */
  t: number;
  /** 0..1 within the current beat / bar */
  beatPhase: number;
  barPhase: number;
  beat: number;
  bar: number;
  /** the singer on the mic (index) or -1 between turns / in the intro */
  active: number;
  /** the singer up next */
  next: number;
  /** the round is over (everyone had their turn) */
  done: boolean;
  /** the active singer's phrase now (0-based) and how many they have — the on-screen caption follows it */
  phrase: number;
  phrases: number;
  /** that phrase's index among the take's own phrases (the caption's piece) and the share of its words heard (0..1) */
  phraseIdx: number;
  said: number;
  /** the intro countdown: 3, 2, 1 on the last beats before the first voice, then 0 */
  count: number;
  /** the beat is cut now (the bar of silence before the last person) */
  cut: boolean;
  /** turns started / turns in the round (the ring spins faster as it goes) */
  turnsDone: number;
  turnsTotal: number;
}

// --- the effects worker (client 2026-12-07: the beat and the hopping never stutter while a voice is made) ---------

let worker: Worker | null | undefined;
let jobId = 0;
const waiting = new Map<number, { ok: (r: TakeReady) => void; no: (e: unknown) => void }>();

function fxWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    if (typeof Worker === 'undefined') return (worker = null);
    const w = new Worker(new URL('./fx.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; r?: TakeReady; error?: string }>) => {
      const h = waiting.get(e.data.id);
      if (!h) return;
      waiting.delete(e.data.id);
      if (e.data.ok && e.data.r) h.ok(e.data.r);
      else h.no(new Error(e.data.error ?? 'fx'));
    };
    w.onerror = () => {
      // the worker could not load (an old browser): every job from now on runs on the page
      for (const h of waiting.values()) h.no(new Error('worker'));
      waiting.clear();
      worker = null;
    };
    return (worker = w);
  } catch {
    return (worker = null);
  }
}

/** a worker that has not answered in this long is given up on: this take is made on the page (the round goes on) */
export const WORKER_TIMEOUT_MS = 8000;

/** a take through the mode's speed and voice, off the main thread when a worker can run (else on the page) */
export function runTake(job: TakeJob): Promise<TakeReady> {
  const w = fxWorker();
  if (!w) return Promise.resolve(processTake(job));
  const id = ++jobId;
  return new Promise<TakeReady>((ok, no) => {
    // a worker that loaded but never answers (a bundler or CSP quirk): the page takes over after the timeout
    const timer = setTimeout(() => {
      if (waiting.delete(id)) no(new Error('worker timeout'));
    }, WORKER_TIMEOUT_MS);
    waiting.set(id, {
      ok: (r) => (clearTimeout(timer), ok(r)),
      no: (e) => (clearTimeout(timer), no(e)),
    });
    // the take is copied (it stays cached for the other voices)
    w.postMessage({ id, job: { ...job, x: job.x.slice() } });
  }).catch(() => processTake(job));
}

/** for tests: forget the worker (the next take creates or skips it again) */
export function resetFxWorker(): void {
  worker = undefined;
  waiting.clear();
}

// --- little sounds made in code: the DJ scratch between people, the air horn and the crowd on a cheer ---------------

function noiseBuf(ctx: BaseAudioContext, sec: number, shape: (t: number, k: number) => number): AudioBuffer {
  const n = Math.round(sec * ctx.sampleRate);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let k = 0; k < n; k++) d[k] = shape(k / ctx.sampleRate, k);
  return b;
}

/** a "wika-wika" record scratch, ~0.3 s: a tone and grit swept back and forth like a hand on the record */
export function scratchBuffer(ctx: BaseAudioContext): AudioBuffer {
  let ph = 0;
  return noiseBuf(ctx, 0.32, (t) => {
    const sweep = Math.sin(t * Math.PI * 2 * 6.2); // two back-and-forth strokes
    const hz = 260 + 900 * Math.abs(sweep);
    ph += hz / ctx.sampleRate;
    const env = Math.sin(Math.PI * Math.min(1, t / 0.32)) * (0.55 + 0.45 * Math.abs(sweep));
    const tone = Math.sin(2 * Math.PI * ph) + 0.35 * Math.sin(4 * Math.PI * ph);
    return (tone * 0.5 + (Math.random() * 2 - 1) * 0.35 * Math.abs(sweep)) * env * 0.55;
  });
}

/** an air horn blast (three detuned saws, the pitch falling a little), ~0.55 s */
export function hornBuffer(ctx: BaseAudioContext): AudioBuffer {
  const ph = [0, 0, 0];
  return noiseBuf(ctx, 0.55, (t) => {
    const f = 466 * (1 - 0.06 * Math.min(1, t / 0.5));
    let v = 0;
    [1, 1.007, 0.994].forEach((d, i) => {
      ph[i] += (f * d) / ctx.sampleRate;
      v += 2 * (ph[i] - Math.floor(ph[i])) - 1;
    });
    const env = Math.min(1, t / 0.015) * (t > 0.45 ? Math.max(0, 1 - (t - 0.45) / 0.1) : 1);
    return (v / 3) * env * 0.42;
  });
}

/** a crowd "ooh!": noise through a vowel-ish band, swelling and falling, ~0.9 s */
export function crowdBuffer(ctx: BaseAudioContext): AudioBuffer {
  let a = 0;
  let b = 0;
  return noiseBuf(ctx, 0.9, (t) => {
    // a cheap resonant band around 500–700 Hz (two one-pole stages on white noise, the "oh")
    const w = Math.random() * 2 - 1;
    a += 0.18 * (w - a);
    b += 0.12 * (a - b);
    const env = Math.sin(Math.PI * Math.min(1, t / 0.9)) ** 1.5;
    return (a - b) * env * 2.2;
  });
}

/** a rising noise sweep into the drop, ~1.2 s (the fallback for the recorded riser) */
export function riserBuffer(ctx: BaseAudioContext): AudioBuffer {
  let a = 0;
  return noiseBuf(ctx, 1.2, (t) => {
    const k = Math.min(1, t / 1.2);
    a += (0.02 + 0.5 * k * k) * ((Math.random() * 2 - 1) - a);
    return a * k * k * 0.6;
  });
}

/** a short bright ping (the fallback for the recorded sparkle) */
export function sparkleBuffer(ctx: BaseAudioContext): AudioBuffer {
  return noiseBuf(ctx, 0.35, (t) => Math.sin(2 * Math.PI * 1760 * t) * Math.exp(-t * 14) * 0.35 + Math.sin(2 * Math.PI * 2637 * t) * Math.exp(-t * 18) * 0.2);
}

const sfxCache = new Map<string, Promise<AudioBuffer | null>>();
/** a sound from the table: every listed file that loads, else [the one made in code] */
async function loadSfx(ctx: AudioContext, name: CypherSfx, made: (c: BaseAudioContext) => AudioBuffer): Promise<AudioBuffer[]> {
  const got = await Promise.all(
    CYPHER_SFX[name].map((src) => {
      let p = sfxCache.get(src);
      if (!p) {
        p = fetch(src)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
          .then((b) => ctx.decodeAudioData(b))
          .catch(() => null);
        sfxCache.set(src, p);
      }
      return p;
    }),
  );
  const ok = got.filter((b): b is AudioBuffer => !!b);
  return ok.length ? ok : [made(ctx)];
}

/** a crowd for the end of a round when no recording loads: the code-made crowd, longer */
const applauseMade = (c: BaseAudioContext) => crowdBuffer(c);

const LOOKAHEAD_S = 2.5;
const TICK_MS = 60;

function muted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/** our arrays are always on a plain ArrayBuffer (never shared): what copyToChannel wants */
const own = (a: Float32Array) => a as Float32Array<ArrayBuffer>;

const voiceCache = new Map<string, Promise<Float32Array | null>>();
const fxCache = new Map<string, Ready>();

/** fetch + decode + downmix a voice once (kept for the visit) */
function loadVoice(ctx: BaseAudioContext, url: string): Promise<Float32Array | null> {
  let p = voiceCache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => ctx.decodeAudioData(b))
      .then((buf) => {
        const n = buf.length;
        const x = new Float32Array(n);
        for (let c = 0; c < buf.numberOfChannels; c++) {
          const d = buf.getChannelData(c);
          for (let k = 0; k < n; k++) x[k] += d[k] / buf.numberOfChannels;
        }
        return x;
      })
      .catch(() => null);
    voiceCache.set(url, p);
  }
  return p;
}

async function loadBeat(ctx: AudioContext, mode: CypherMode): Promise<AudioBuffer> {
  if (mode.beat.src) {
    try {
      const r = await fetch(mode.beat.src);
      if (r.ok) return await ctx.decodeAudioData(await r.arrayBuffer());
    } catch {
      // the placeholder below
    }
  }
  const [l, r] = synthBeat(mode, ctx.sampleRate);
  const buf = ctx.createBuffer(2, l.length, ctx.sampleRate);
  buf.copyToChannel(own(l), 0);
  buf.copyToChannel(own(r), 1);
  return buf;
}

export interface EngineOptions {
  roundEnd?: () => void;
  /** manual: nobody is laid on their own; `enqueue` lays a singer on the next bar (the record race's pickups) */
  manual?: boolean;
  /** the voices' speed (pitch kept), instead of the mode's (client 2026-12-07: the race's turns snappier) */
  speed?: number;
}

/** the beat's level a cut drops to (silence, with a whisper of the hats left so it is not dead air) */
const CUT_LEVEL = 0.04;
/** the cypher's mix level into the app's master limiter (≈ −2 dB of headroom) */
export const CYPHER_HEADROOM = 0.8;
/** the intro's muffle: a low-pass this low until the drop */
const INTRO_HZ = 420;

export class CypherEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private beatSrc: AudioBufferSourceNode | null = null;
  private beatBuf: AudioBuffer | null = null;
  private t0 = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private ready = new Map<number, Ready | null>();
  /** the beat's chain: source → intro filter → cut gain → duck gain → out */
  private beatGain: GainNode | null = null;
  private cutGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private fx: Partial<Record<CypherSfx, AudioBuffer[]>> = {};
  private fxTurn: Partial<Record<CypherSfx, number>> = {};
  private lastAww = -Infinity;
  private turns: Scheduled[] = [];
  /** who goes next (index into singers) and when the next turn may start (beat time) */
  private queue: number[] = [];
  private cursor = 0;
  private stopped = false;
  private failed = new Set<number>();
  private meter: AnalyserNode | null = null;
  private meterBuf: Float32Array<ArrayBuffer> | null = null;
  private total = 0;
  private cuts: { from: number; to: number }[] = [];
  private firstAt = 0;
  private tapDest: MediaStreamAudioDestinationNode | null = null;
  /** each singer's voice for this round (the mode's pool, dealt at random; stable for the round) */
  readonly voices: VoicePreset[];

  constructor(
    readonly mode: CypherMode,
    readonly singers: CypherSinger[],
    private readonly on: EngineOptions = {},
  ) {
    this.voices = dealVoices(mode, singers.length);
  }

  /** call inside the tap that picks the mode (opens the sound on iPhone) */
  static unlock(): void {
    primeMedia();
    unlockAudio();
  }

  /** load the beat, the sounds and the first voices; resolves when it can start */
  async prepare(): Promise<boolean> {
    const ctx = audioCtx();
    if (!ctx) return false;
    this.ctx = ctx;
    const [beat, scratch, horn, crowd, applause, shocked, aww, riser, sparkle] = await Promise.all([
      loadBeat(ctx, this.mode),
      loadSfx(ctx, 'scratch', scratchBuffer),
      loadSfx(ctx, 'horn', hornBuffer),
      loadSfx(ctx, 'crowd', crowdBuffer),
      loadSfx(ctx, 'applause', applauseMade),
      loadSfx(ctx, 'shocked', crowdBuffer),
      loadSfx(ctx, 'aww', crowdBuffer),
      loadSfx(ctx, 'riser', riserBuffer),
      loadSfx(ctx, 'sparkle', sparkleBuffer),
    ]);
    this.beatBuf = beat;
    this.fx = { scratch, horn, crowd, applause, shocked, aww, riser, sparkle };
    // the first two singers before the start, the rest while the beat plays
    const first = [0, 1];
    await Promise.all(first.filter((i) => i < this.singers.length).map((i) => this.readyOf(i)));
    for (let i = 0; i < this.singers.length; i++) if (!first.includes(i)) void this.readyOf(i);
    return !this.stopped;
  }

  private async readyOf(i: number): Promise<Ready | null> {
    if (this.ready.has(i)) return this.ready.get(i) ?? null;
    const s = this.singers[i];
    const ctx = this.ctx;
    if (!s?.url || !ctx) {
      this.ready.set(i, null);
      return null;
    }
    const preset = this.voices[i] ?? this.mode.voice;
    const speed = this.on.speed ?? this.mode.speed;
    const key = `${s.url}|${preset}|${this.mode.beat.key.root}|${speed}|${ctx.sampleRate}`;
    const hit = fxCache.get(key);
    if (hit) {
      this.ready.set(i, hit);
      return hit;
    }
    const x = await loadVoice(ctx, s.url);
    if (!x || this.stopped) {
      this.ready.set(i, null);
      if (!x) this.failed.add(i);
      return null;
    }
    const sr = ctx.sampleRate;
    const bar = barSeconds(this.mode.beat);
    // sped up to the mode's tempo, through the voice and cut into phrases — in the worker (no stutter on the page)
    const done = await runTake({ x, sr, preset, rootHz: rootHz(this.mode.beat.key.root), scale: SCALES[this.mode.beat.key.scale], speed, maxPhraseS: bar * 1.05 });
    const r: Ready = { stereo: [done.L, done.R], phrases: done.phrases, voiced: done.voiced, curves: done.curves };
    fxCache.set(key, r);
    if (fxCache.size > 48) fxCache.delete(fxCache.keys().next().value!);
    this.ready.set(i, r);
    return r;
  }

  /** each singer's caption material: the voiced seconds of their phrases (null until their voice is made) */
  voicedOf(who: number): number[] | null {
    return this.ready.get(who)?.voiced ?? null;
  }

  /** start the beat now (the first voice comes in on the drop) */
  start(order?: number[]): void {
    const ctx = this.ctx;
    if (!ctx || !this.beatBuf || this.stopped) return;
    const out = ctx.createGain();
    out.gain.value = muted() ? 0 : 1;
    // headroom before the app's master limiter (client 2026-12-07, demo 3): beat + voice + effects stay under its
    // threshold, so it only catches a stray peak instead of squashing the whole mix
    const head = ctx.createGain();
    head.gain.value = CYPHER_HEADROOM;
    out.connect(head).connect(showBus(ctx));
    this.out = out;
    // the voices' level (the race's hologram moves with it): an analyser on the voices only, through a silent gain
    const meter = ctx.createAnalyser();
    meter.fftSize = 512;
    const mute = ctx.createGain();
    mute.gain.value = 0;
    meter.connect(mute).connect(out);
    this.meter = meter;
    const src = ctx.createBufferSource();
    src.buffer = this.beatBuf;
    // a real track plays through from its start; a round that outlasts it goes back to the loop's bar (sample-exact)
    const loop = loopOf(this.mode.beat);
    src.loop = true;
    src.loopStart = loop.from;
    src.loopEnd = Math.min(this.beatBuf.duration, loop.to);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.9;
    const cut = ctx.createGain();
    const g = ctx.createGain();
    g.gain.value = this.beatLevel();
    src.connect(filter).connect(cut).connect(g).connect(out);
    this.filter = filter;
    this.cutGain = cut;
    this.beatGain = g;
    this.t0 = ctx.currentTime + 0.12;
    // the drop (client: もっとワクワク): muffled from the start, wide open on the first voice's bar line, a riser into it
    const { firstAt } = introOf(this.mode.beat);
    this.firstAt = firstAt;
    filter.frequency.setValueAtTime(INTRO_HZ, ctx.currentTime);
    filter.frequency.setValueAtTime(INTRO_HZ, this.t0 + Math.max(0, firstAt - 0.06));
    filter.frequency.exponentialRampToValueAtTime(20000, this.t0 + firstAt);
    const riser = this.pick('riser');
    if (riser && firstAt > 0.6) this.shot(riser, this.t0 + firstAt - Math.min(riser.duration, firstAt - 0.1), 0.55);
    this.shot(this.pick('horn'), this.t0 + firstAt, 0.45);
    src.start(this.t0);
    this.beatSrc = src;
    this.queue = (order ?? this.singers.map((_, i) => i)).filter((i) => i < this.singers.length);
    this.total = this.on.manual ? 0 : this.queue.length;
    // the first kororin on the first bar line the beat allows (the client's rapper beat: its drop at 4.08 s)
    this.cursor = downbeatOf(this.mode.beat);
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  /** beat time now (what is heard: the audio clock minus the output latency) */
  now(): number {
    const ctx = this.ctx;
    if (!ctx) return -1;
    const lat = (ctx as AudioContext & { outputLatency?: number }).outputLatency || ctx.baseLatency || 0;
    return ctx.currentTime - lat - this.t0;
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || this.stopped) return;
    const t = ctx.currentTime - this.t0;
    // lay the next people while the last laid turn ends within the look-ahead
    while (this.queue.length) {
        const lastEnd = this.turns.length ? this.turns[this.turns.length - 1].end : -Infinity;
        const from = Math.max(this.cursor, t + 0.2);
        if (lastEnd > t + LOOKAHEAD_S) break;
        const who = this.queue[0];
        const r = this.ready.get(who);
        if (r === undefined) {
          // still being made: try again next tick (the beat goes on, the bar it starts on moves along)
          void this.readyOf(who);
          break;
        }
        this.queue.shift();
        if (!r || !r.phrases.length) continue;
        // the last of 3+ people: a bar of the beat cut out before them, then the beat crashes back in with their voice
        const last = !this.on.manual && !this.queue.length && this.turns.length >= 2;
        this.lay(who, r, from, r.phrases.map((_, k) => k), last ? 'cut' : undefined);
      }
    const last = this.turns[this.turns.length - 1];
    const empty = !this.queue.length;
    if (empty && (!last || t > last.end + barSeconds(this.mode.beat))) {
      this.clearTimer();
      if (!this.on.manual) this.on.roundEnd?.();
    }
  }

  private beatLevel(duck = false): number {
    return Math.pow(10, (this.mode.beat.gainDb + (duck ? this.mode.duckDb : 0)) / 20);
  }

  /** a one-shot sound on the clock (scratch / horn / crowd / riser / sparkle) */
  private shot(buf: AudioBuffer | undefined, at: number, gain = 1, rate = 1): void {
    const ctx = this.ctx;
    if (!ctx || !buf || !this.out) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    // every effect follows 効果音の音量 (lib/sfxVolume: 小 by default, オフ silences them)
    g.gain.value = gain * sfxGain();
    if (g.gain.value <= 0) return;
    src.connect(g).connect(this.out);
    src.start(Math.max(ctx.currentTime, at));
  }

  /** the next variant of a sound (the two air horns alternate, the crowds take turns) */
  private pick(name: CypherSfx): AudioBuffer | undefined {
    const list = this.fx[name];
    if (!list?.length) return undefined;
    const k = this.fxTurn[name] ?? Math.floor(Math.random() * list.length);
    this.fxTurn[name] = (k + 1) % list.length;
    return list[k % list.length];
  }

  /**
   * a cheer tap: an air horn and the crowd, right now. A streak (client 2026-12-07: 「応援が続くとどんどん」) piles
   * them up — from 3 in a row the other horn on top, from 5 a third blast and a louder crowd, a sparkle on 3, 5 and 8.
   */
  cheer(streak = 1): void {
    const ctx = this.ctx;
    if (!ctx || this.stopped) return;
    const now = ctx.currentTime;
    this.shot(this.pick('horn'), now + 0.01, 0.62);
    if (streak >= 3) this.shot(this.pick('horn'), now + 0.12, 0.45);
    if (streak >= 5) this.shot(this.pick('horn'), now + 0.26, 0.4);
    this.shot(this.pick('crowd'), now + 0.05, Math.min(1.1, 0.6 + streak * 0.08));
    if (streak === 3 || streak === 5 || streak === 8) this.shot(this.pick('sparkle'), now + 0.02, 0.6);
  }

  /** the end of a round: the crowd cheers and claps */
  applause(): void {
    const ctx = this.ctx;
    if (!ctx || this.stopped) return;
    this.shot(this.pick('applause'), ctx.currentTime + 0.02, 0.85);
    this.shot(this.pick('horn'), ctx.currentTime + 0.05, 0.5);
  }

  private lay(who: number, r: Ready, from: number, idx: number[], entry?: 'cut' | 'bar'): void {
    const ctx = this.ctx!;
    const first = !this.turns.length;
    const phrases = idx.map((k) => r.phrases[k]);
    let start = from;
    if (entry === 'cut') {
      // the beat drops out from just after the last person until the bar line this one comes in on
      const prevEnd = this.turns[this.turns.length - 1].end;
      const { at, cut } = lastEntry(prevEnd, this.mode.beat);
      start = at;
      this.cuts.push(cut);
      const cg = this.cutGain;
      if (cg) {
        cg.gain.setTargetAtTime(CUT_LEVEL, this.t0 + cut.from, 0.03);
        cg.gain.setValueAtTime(CUT_LEVEL, this.t0 + cut.to - 0.01);
        cg.gain.linearRampToValueAtTime(1, this.t0 + cut.to);
      }
      // the crowd gasps as the beat drops out, a riser through the silence, the horn as the beat crashes back in
      this.shot(this.pick('shocked'), this.t0 + cut.from + 0.05, 0.8);
      const riser = this.pick('riser');
      if (riser) this.shot(riser, this.t0 + Math.max(cut.from, cut.to - riser.duration), 0.5);
      this.shot(this.pick('horn'), this.t0 + cut.to, 0.5);
    }
    const { placed, end } = placePerson(phrases, this.mode.beat, start, {
      entry: first || entry ? 'bar' : 'beat',
      phraseStep: this.mode.phraseStep,
      fit: !this.on.manual,
    });
    // the DJ hands over: a scratch just before the next person comes in (not before the first, not into a cut)
    if (!first && entry !== 'cut' && placed.length) {
      // the recorded scratches are already quiet (~-20 LUFS); it ends just before the voice, never over it
      const sc = this.pick('scratch');
      if (sc) this.shot(sc, this.t0 + placed[0].at - Math.min(0.5, sc.duration + 0.02), 1);
    }
    // the beat dips under the voice (the words on top), back up after
    const bg = this.beatGain;
    if (bg && placed.length) {
      // smooth, small dips (demo 3: a deep, quick duck made the beat "breathe" with every turn)
      bg.gain.setTargetAtTime(this.beatLevel(true), this.t0 + placed[0].at - 0.15, 0.1);
      bg.gain.setTargetAtTime(this.beatLevel(false), this.t0 + end + 0.15, 0.3);
    }
    const sr = ctx.sampleRate;
    const sources: AudioBufferSourceNode[] = [];
    placed.forEach((p, i) => {
      const tail = i === placed.length - 1 ? 0.9 : 0.12;
      const a = Math.round(p.from * sr);
      const b = Math.min(r.stereo[0].length, Math.round((p.to + tail) * sr));
      if (b <= a) return;
      let L: Float32Array = r.stereo[0].slice(a, b);
      let R: Float32Array = r.stereo[1].slice(a, b);
      // a fit of a couple of percent is not heard: skipped (less work on the page while the beat plays)
      if (Math.abs(p.stretch - 1) > 0.02) {
        L = stretch(L, sr, p.stretch);
        R = stretch(R, sr, p.stretch);
      }
      const f = Math.min(Math.round(sr * 0.008), Math.floor(L.length / 2));
      for (let k = 0; k < f; k++) {
        const e = L.length - 1 - k;
        L[k] *= k / f;
        R[k] *= k / f;
        L[e] *= k / f;
        R[e] *= k / f;
      }
      const buf = ctx.createBuffer(2, L.length, sr);
      buf.copyToChannel(own(L), 0);
      buf.copyToChannel(own(R), 1);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.out!);
      if (this.meter) src.connect(this.meter);
      src.start(this.t0 + p.at);
      sources.push(src);
    });
    this.turns.push({ who, placed, idx, start: placed[0]?.at ?? start, end, sources });
    // the next person on the beat after this one finished (client: no long gaps between people)
    this.cursor = handoffFrom(end, this.mode.beat);
  }

  /**
   * the record race (manual): this singer goes on after whoever is on the mic, on the next bar line (never cutting
   * anyone off). Picked twice before their turn = once. Their voice is made now if it isn't yet.
   */
  enqueue(who: number): void {
    if (!this.ctx || this.stopped || this.failed.has(who) || this.queue.includes(who)) return;
    this.queue.push(who);
    void this.readyOf(who);
    if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  /** load a singer's voice ahead (the race calls it as their kororin comes into view) */
  /**
   * the record race (client 2026-12-07: the next row arrives when the voice ends): the last turn laid — who, when it
   * sounds (beat time, as state().t) — and `next`, when the next person could come in (on the beat after it ends)
   */
  lastLaid(): { who: number; start: number; end: number; next: number } | null {
    const t = this.turns[this.turns.length - 1];
    return t ? { who: t.who, start: t.start, end: t.end, next: this.cursor } : null;
  }

  /** how loud the voices are now (0…1, a smoothed RMS): the race's hologram bobs and "talks" with it */
  voiceLevel(): number {
    const m = this.meter;
    if (!m) return 0;
    if (!this.meterBuf || this.meterBuf.length !== m.fftSize) this.meterBuf = new Float32Array(new ArrayBuffer(m.fftSize * 4));
    m.getFloatTimeDomainData(this.meterBuf);
    let sum = 0;
    for (let i = 0; i < this.meterBuf.length; i++) sum += this.meterBuf[i] * this.meterBuf[i];
    return Math.min(1, Math.sqrt(sum / this.meterBuf.length) * 4);
  }

  /** this singer can't sing (no voice, or it failed to load) */
  skipped(who: number): boolean {
    return this.failed.has(who) || this.ready.get(who) === null;
  }

  warm(who: number): void {
    void this.readyOf(who);
  }

  /** jump to a singer now: what was laid ahead is cancelled, they come in on the next beat */
  jumpTo(who: number): void {
    if (!this.ctx || this.stopped) return;
    const t = this.ctx.currentTime - this.t0;
    // someone cut off mid-turn: a playful "aww" from the crowd (at most once in 20 s, so it stays a joke)
    const cutOff = this.turns.some((x) => x.start <= t && x.end > t + 0.5 && x.who !== who);
    if (cutOff && this.ctx.currentTime - this.lastAww > 20) {
      this.lastAww = this.ctx.currentTime;
      this.shot(this.pick('aww'), this.ctx.currentTime + 0.02, 0.55);
    }
    for (const turn of this.turns) {
      if (turn.end <= t) continue;
      for (const s of turn.sources) {
        try {
          s.stop();
        } catch {
          // not started yet / already stopped
        }
      }
      turn.end = Math.min(turn.end, t);
    }
    this.turns = this.turns.filter((x) => x.start <= t);
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.beatGain) {
        this.beatGain.gain.cancelScheduledValues(now);
        this.beatGain.gain.setTargetAtTime(this.beatLevel(false), now, 0.05);
      }
      // a cut laid ahead is called off too
      if (this.cutGain) {
        this.cutGain.gain.cancelScheduledValues(now);
        this.cutGain.gain.setTargetAtTime(1, now, 0.03);
      }
      this.cuts = this.cuts.filter((c) => c.from <= t);
    }
    const rest = this.singers.map((_, i) => i).filter((i) => i !== who);
    const k = rest.findIndex((i) => i > who);
    this.queue = [who, ...(k < 0 ? rest : [...rest.slice(k), ...rest.slice(0, k)])].filter((i) => !this.failed.has(i));
    this.total = this.turns.length + this.queue.length;
    this.cursor = t + 0.05;
    if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  /** the beat and the turns as heard now */
  state(): CypherState {
    const t = this.now();
    const b1 = beatSeconds(this.mode.beat);
    const bar = barSeconds(this.mode.beat);
    const turn = this.turns.find((x) => t >= x.start - 0.05 && t < x.end + 0.25);
    const ahead = this.turns.find((x) => x.start > t);
    // the grid from the beat's own bar line (a real track's first bar is not at 0)
    const g = t - downbeatOf(this.mode.beat);
    const pos = (v: number, step: number) => ((v / step) % 1 + 1) % 1;
    const beat = Math.floor(g / b1);
    let phrase = 0;
    if (turn) for (let i = 0; i < turn.placed.length; i++) if (t >= turn.placed[i].at - 0.05) phrase = i;
    let said = 0;
    let phraseIdx = 0;
    if (turn && turn.placed[phrase]) {
      const p = turn.placed[phrase];
      phraseIdx = turn.idx[phrase] ?? phrase;
      const len = Math.max(0.05, (p.to - p.from) * p.stretch);
      said = saidAt(this.ready.get(turn.who)?.curves[phraseIdx], (t - p.at) / len);
    }
    const toFirst = this.firstAt - t;
    // 3 · 2 · 1 on the last three beats before the drop
    const count = toFirst > 0 && toFirst <= 3 * b1 + 0.02 ? Math.min(3, Math.ceil(toFirst / b1 - 1e-6)) : 0;
    const turnsDone = this.turns.filter((x) => x.start <= t).length;
    return {
      phrase,
      phrases: turn ? turn.placed.length : 0,
      phraseIdx,
      said,
      count,
      cut: this.cuts.some((c) => t >= c.from && t < c.to),
      turnsDone,
      turnsTotal: Math.max(this.total, turnsDone),
      t,
      beatPhase: t < 0 ? 0 : pos(g, b1),
      barPhase: t < 0 ? 0 : pos(g, bar),
      beat,
      bar: Math.floor(g / bar),
      active: turn ? turn.who : -1,
      next: ahead ? ahead.who : (this.queue[0] ?? -1),
      done: !this.queue.length && !ahead && !turn && this.turns.length > 0,
    };
  }

  /**
   * the mix as a MediaStream (the 15-second clip recorder, client 2026-12-07): everything the cypher plays — beat,
   * voices and sounds — also goes to this stream. Nothing leaves the phone.
   */
  captureStream(): MediaStream | null {
    const ctx = this.ctx;
    if (!ctx || !this.out) return null;
    if (!this.tapDest) {
      try {
        this.tapDest = ctx.createMediaStreamDestination();
        this.out.connect(this.tapDest);
      } catch {
        return null;
      }
    }
    return this.tapDest.stream;
  }

  setMuted(m: boolean): void {
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  private clearTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** stop with a short fade */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.clearTimer();
    const ctx = this.ctx;
    const out = this.out;
    if (ctx && out) {
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      const all = [this.beatSrc, ...this.turns.flatMap((x) => x.sources)];
      setTimeout(() => {
        for (const s of all)
          try {
            s?.stop();
          } catch {
            // already stopped
          }
        out.disconnect();
      }, 600);
    }
  }
}
