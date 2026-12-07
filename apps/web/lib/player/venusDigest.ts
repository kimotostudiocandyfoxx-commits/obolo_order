/**
 * A radio show's digest for 金星のショー (client 2026-12-07): the ~10 s that play when the dial lands on a station and when
 * the cloud surfer catches a sound wave — the shows are long talks, so the show only ever plays these; a tap opens the
 * whole show in its maker's radio station (ON AIR).
 *
 * Found once per show and kept (in memory and on this device). Its sound is listened to once (mono RMS every 0.25 s,
 * mercuryHook's rmsOf): each 10 s window is scored by how LIVELY it is — its loudness plus how much the loudness moves
 * (talk and laughter move, a quiet stretch or a flat bed of music does not), never in the first 8 % or the last 8 % —
 * and the best one's start is moved onto the start of a sentence: the end of the nearest short pause just before it
 * (else within a moment after it), so a digest does not begin mid-word. A show that cannot be listened to (no CORS, too
 * short, decoding fails) starts ~25 % in. One show is listened to at a time. Pure parts tested in venusShow.test.ts.
 */
import { rmsOf, RMS_STEP_S, onsetNear } from './mercuryHook';

export const VENUS_DIGEST_S = 10;
const KEY = (id: string) => `obolo.vdigest.${id}`;

/** when nothing better is known: ~25 % into the show (never past its last VENUS_DIGEST_S) */
export function fallbackVenusDigest(seconds: number | null | undefined): number {
  if (!seconds || !Number.isFinite(seconds) || seconds <= VENUS_DIGEST_S + 4) return 0;
  return +Math.min(seconds * 0.25, seconds - VENUS_DIGEST_S).toFixed(2);
}

/** each window's liveliness: its mean loudness plus how much its loudness moves from step to step */
export function livelyStart(rms: Float32Array, step = RMS_STEP_S, len = VENUS_DIGEST_S): number | null {
  const dur = rms.length * step;
  const w = Math.round(len / step);
  if (dur < len + 4 || w < 2) return null;
  const first = Math.floor((dur * 0.08) / step);
  const last = Math.floor((dur * 0.92 - len) / step);
  if (last < first) return Math.max(0, (dur - len) / 2);
  // running sums of loudness and of its movement
  const lv = new Float32Array(rms.length + 1);
  const mv = new Float32Array(rms.length + 1);
  for (let i = 0; i < rms.length; i++) {
    lv[i + 1] = lv[i] + rms[i];
    mv[i + 1] = mv[i] + (i > 0 ? Math.abs(rms[i] - rms[i - 1]) : 0);
  }
  let best = first;
  let bestScore = -1;
  for (let i = first; i <= last; i++) {
    const loud = (lv[i + w] - lv[i]) / w;
    const move = (mv[i + w] - mv[i + 1]) / (w - 1);
    const score = loud + move * 1.6;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best * step;
}

/**
 * the start of the sentence nearest `at`: the end of a short pause (loudness under a third of the stretch's own) within
 * `before` seconds before it, the nearest such; else within `after` seconds after it; else the strongest rise near it
 */
export function sentenceStart(rms: Float32Array, at: number, step = RMS_STEP_S, before = 3, after = 1.5): number {
  const c = Math.round(at / step);
  const a = Math.max(1, c - Math.round(before / step));
  const b = Math.min(rms.length - 1, c + Math.round(after / step));
  let sum = 0;
  let n = 0;
  for (let i = Math.max(0, c - 8); i < Math.min(rms.length, c + 40); i++) (sum += rms[i]), n++;
  const quiet = (n ? sum / n : 0) * 0.34;
  // the pause's last quiet step followed by sound: the sentence starts on the next step
  const isStart = (i: number) => rms[i - 1] <= quiet && rms[i] > quiet;
  for (let i = c; i >= a; i--) if (isStart(i)) return Math.max(0, (i - 0.5) * step);
  for (let i = c + 1; i <= b; i++) if (isStart(i)) return Math.max(0, (i - 0.5) * step);
  return onsetNear(rms, at, 1, step);
}

/** the digest's start in a loudness track (seconds), else the ~25 % fallback for that length */
export function findVenusDigest(rms: Float32Array, step = RMS_STEP_S): number {
  const dur = rms.length * step;
  const at = livelyStart(rms, step);
  if (at == null) return fallbackVenusDigest(dur);
  return +Math.min(Math.max(0, sentenceStart(rms, at, step)), Math.max(0, dur - VENUS_DIGEST_S)).toFixed(2);
}

const mem = new Map<string, number>();
const busy = new Map<string, Promise<number>>();
let chain: Promise<unknown> = Promise.resolve();

function stored(id: string): number | null {
  try {
    const v = parseFloat(localStorage.getItem(KEY(id)) ?? '');
    return Number.isFinite(v) && v >= 0 ? v : null;
  } catch {
    return null;
  }
}
function keep(id: string, at: number) {
  mem.set(id, at);
  try {
    localStorage.setItem(KEY(id), at.toFixed(2));
  } catch {
    /* fine: kept in memory */
  }
}

/** a digest already found (no work): from memory or this device */
export const knownVenusDigest = (id: string): number | null => mem.get(id) ?? stored(id);

/**
 * the digest's start (seconds): known at once when found before; otherwise the show's sound is fetched and listened to
 * once, one show at a time; a failure falls back to ~25 %
 */
export function venusDigestOf(s: { id: string; url: string | null; seconds?: number | null }, ctx: BaseAudioContext | null): Promise<number> {
  const k = knownVenusDigest(s.id);
  if (k != null) return Promise.resolve(k);
  const run = busy.get(s.id);
  if (run) return run;
  const p = chain.then(async () => {
    if (!ctx || !s.url) return fallbackVenusDigest(s.seconds);
    try {
      const res = await fetch(s.url, { mode: 'cors' });
      if (!res.ok) throw new Error(String(res.status));
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      const chans = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i));
      const at = findVenusDigest(rmsOf(chans, buf.sampleRate));
      keep(s.id, at);
      return at;
    } catch {
      return fallbackVenusDigest(s.seconds);
    } finally {
      busy.delete(s.id);
    }
  });
  chain = p.catch(() => undefined);
  busy.set(s.id, p);
  return p;
}

export function _resetVenusDigests() {
  mem.clear();
  busy.clear();
  chain = Promise.resolve();
}
