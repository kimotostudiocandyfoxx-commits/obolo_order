import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { MUTE_KEY } from '@/lib/planetTemplate/sound';
import { primeMedia } from '@/lib/player/mediaPool';
import { synthBeat } from './beats';
import { SCALES, stretch, type Stereo, type VoicePreset } from './dsp';
import { processTake, type TakeJob, type TakeReady } from './fx';
import { barSeconds, beatSeconds, dealVoices, downbeatOf, loopOf, rootHz, type CypherMode } from './modes';
import { handoffFrom, placePerson, type Placed } from './plan';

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
}

interface Scheduled {
  who: number;
  placed: Placed[];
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

/** a take through the mode's speed and voice, off the main thread when a worker can run (else on the page) */
function runTake(job: TakeJob): Promise<TakeReady> {
  const w = fxWorker();
  if (!w) return Promise.resolve(processTake(job));
  const id = ++jobId;
  return new Promise<TakeReady>((ok, no) => {
    waiting.set(id, { ok, no });
    // the take is copied (it stays cached for the other voices)
    w.postMessage({ id, job: { ...job, x: job.x.slice() } });
  }).catch(() => processTake(job));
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

export class CypherEngine {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private beatSrc: AudioBufferSourceNode | null = null;
  private beatBuf: AudioBuffer | null = null;
  private t0 = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private ready = new Map<number, Ready | null>();
  private beatGain: GainNode | null = null;
  private fx: { scratch: AudioBuffer; horn: AudioBuffer; crowd: AudioBuffer } | null = null;
  private turns: Scheduled[] = [];
  /** who goes next (index into singers) and when the next turn may start (beat time) */
  private queue: number[] = [];
  private cursor = 0;
  private stopped = false;
  private failed = new Set<number>();
  /** each singer's voice for this round (the mode's pool, dealt at random; stable for the round) */
  readonly voices: VoicePreset[];

  constructor(
    readonly mode: CypherMode,
    readonly singers: CypherSinger[],
    /** manual: nobody is laid on their own; `enqueue` lays a singer on the next bar (the record race's pickups) */
    private readonly on: { roundEnd?: () => void; manual?: boolean } = {},
  ) {
    this.voices = dealVoices(mode, singers.length);
  }

  /** call inside the tap that picks the mode (opens the sound on iPhone) */
  static unlock(): void {
    primeMedia();
    unlockAudio();
  }

  /** load the beat and the first voices; resolves when it can start */
  async prepare(): Promise<boolean> {
    const ctx = audioCtx();
    if (!ctx) return false;
    this.ctx = ctx;
    this.beatBuf = await loadBeat(ctx, this.mode);
    // the first two singers before the start, the rest while the beat plays
    await Promise.all(this.singers.slice(0, 2).map((_, i) => this.readyOf(i)));
    for (let i = 2; i < this.singers.length; i++) void this.readyOf(i);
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
    const key = `${s.url}|${preset}|${this.mode.beat.key.root}|${this.mode.speed}|${ctx.sampleRate}`;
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
    const done = await runTake({ x, sr, preset, rootHz: rootHz(this.mode.beat.key.root), scale: SCALES[this.mode.beat.key.scale], speed: this.mode.speed, maxPhraseS: bar * 1.05 });
    const r: Ready = { stereo: [done.L, done.R], phrases: done.phrases };
    fxCache.set(key, r);
    if (fxCache.size > 48) fxCache.delete(fxCache.keys().next().value!);
    this.ready.set(i, r);
    return r;
  }

  /** start the beat now (the first voice comes in after the intro) */
  start(order?: number[]): void {
    const ctx = this.ctx;
    if (!ctx || !this.beatBuf || this.stopped) return;
    const out = ctx.createGain();
    out.gain.value = muted() ? 0 : 1;
    out.connect(masterBus(ctx));
    this.out = out;
    const src = ctx.createBufferSource();
    src.buffer = this.beatBuf;
    // a real track plays through from its start; a round that outlasts it goes back to the loop's bar (sample-exact)
    const loop = loopOf(this.mode.beat);
    src.loop = true;
    src.loopStart = loop.from;
    src.loopEnd = Math.min(this.beatBuf.duration, loop.to);
    const g = ctx.createGain();
    g.gain.value = this.beatLevel();
    src.connect(g).connect(out);
    this.beatGain = g;
    this.fx = { scratch: scratchBuffer(ctx), horn: hornBuffer(ctx), crowd: crowdBuffer(ctx) };
    this.t0 = ctx.currentTime + 0.12;
    src.start(this.t0);
    this.beatSrc = src;
    this.queue = order ?? this.singers.map((_, i) => i);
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
      this.lay(who, r, from);
    }
    const last = this.turns[this.turns.length - 1];
    if (!this.queue.length && (!last || t > last.end + barSeconds(this.mode.beat))) {
      this.clearTimer();
      if (!this.on.manual) this.on.roundEnd?.();
    }
  }

  private beatLevel(duck = false): number {
    return Math.pow(10, (this.mode.beat.gainDb + (duck ? this.mode.duckDb : 0)) / 20);
  }

  /** a one-shot sound on the clock (scratch / horn / crowd) */
  private shot(buf: AudioBuffer | undefined, at: number, gain = 1): void {
    const ctx = this.ctx;
    if (!ctx || !buf || !this.out) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.out);
    src.start(Math.max(ctx.currentTime, at));
  }

  /** a cheer tap: the air horn and the crowd, right now */
  cheer(): void {
    const ctx = this.ctx;
    if (!ctx || this.stopped) return;
    this.shot(this.fx?.horn, ctx.currentTime + 0.01, 0.7);
    this.shot(this.fx?.crowd, ctx.currentTime + 0.05, 0.8);
  }

  private lay(who: number, r: Ready, from: number): void {
    const ctx = this.ctx!;
    const first = !this.turns.length;
    const { placed, end } = placePerson(r.phrases, this.mode.beat, from, { entry: first ? 'bar' : 'beat', phraseStep: this.mode.phraseStep });
    // the DJ hands over: a scratch just before the next person comes in (not before the first)
    if (!first && placed.length) this.shot(this.fx?.scratch, this.t0 + placed[0].at - 0.3, 0.55);
    // the beat dips under the voice (the words on top), back up after
    const bg = this.beatGain;
    if (bg && placed.length) {
      bg.gain.setTargetAtTime(this.beatLevel(true), this.t0 + placed[0].at - 0.05, 0.04);
      bg.gain.setTargetAtTime(this.beatLevel(false), this.t0 + end + 0.1, 0.12);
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
      src.start(this.t0 + p.at);
      sources.push(src);
    });
    this.turns.push({ who, placed, start: placed[0]?.at ?? from, end, sources });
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
  warm(who: number): void {
    void this.readyOf(who);
  }

  /** jump to a singer now: what was laid ahead is cancelled, they come in on the next bar */
  jumpTo(who: number): void {
    if (!this.ctx || this.stopped) return;
    const t = this.ctx.currentTime - this.t0;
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
    if (this.beatGain && this.ctx) {
      this.beatGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.beatGain.gain.setTargetAtTime(this.beatLevel(false), this.ctx.currentTime, 0.05);
    }
    const rest = this.singers.map((_, i) => i).filter((i) => i !== who);
    const k = rest.findIndex((i) => i > who);
    this.queue = [who, ...(k < 0 ? rest : [...rest.slice(k), ...rest.slice(0, k)])].filter((i) => !this.failed.has(i));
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
    return {
      phrase,
      phrases: turn ? turn.placed.length : 0,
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
