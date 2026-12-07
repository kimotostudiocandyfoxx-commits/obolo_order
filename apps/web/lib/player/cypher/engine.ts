import { audioCtx, masterBus, unlockAudio } from '@/lib/onboarding/audio';
import { MUTE_KEY } from '@/lib/planetTemplate/sound';
import { primeMedia } from '@/lib/player/mediaPool';
import { synthBeat } from './beats';
import { applyPreset, SCALES, stretch, type Stereo, type VoicePreset } from './dsp';
import { barSeconds, beatSeconds, dealVoices, downbeatOf, loopOf, rootHz, type CypherMode } from './modes';
import { envelope, phrasesOf, placePerson, type Placed } from './plan';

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
    const key = `${s.url}|${preset}|${this.mode.beat.key.root}|${ctx.sampleRate}`;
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
    // let a frame through before the work (the effects take ~0.1 s per take)
    await new Promise((r) => setTimeout(r, 0));
    const sr = ctx.sampleRate;
    const bar = barSeconds(this.mode.beat);
    const phrases = phrasesOf(envelope(x, sr), 0.01, bar * 1.05);
    const stereo = applyPreset(x, sr, preset, { rootHz: rootHz(this.mode.beat.key.root), scale: SCALES[this.mode.beat.key.scale] });
    const r: Ready = { stereo, phrases };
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
    g.gain.value = Math.pow(10, this.mode.beat.gainDb / 20);
    src.connect(g).connect(out);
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

  private lay(who: number, r: Ready, from: number): void {
    const ctx = this.ctx!;
    const { placed, end } = placePerson(r.phrases, this.mode.beat, from);
    const sr = ctx.sampleRate;
    const sources: AudioBufferSourceNode[] = [];
    placed.forEach((p, i) => {
      const tail = i === placed.length - 1 ? 0.9 : 0.12;
      const a = Math.round(p.from * sr);
      const b = Math.min(r.stereo[0].length, Math.round((p.to + tail) * sr));
      if (b <= a) return;
      let L: Float32Array = r.stereo[0].slice(a, b);
      let R: Float32Array = r.stereo[1].slice(a, b);
      if (p.stretch !== 1) {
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
    this.cursor = end + beatSeconds(this.mode.beat);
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
    return {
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
