/**
 * A song's hook (サビ) for 島めぐり (client 2026-12-07): the 15 s that play when the boat comes near an island.
 *
 * Found once per song and kept (in memory and on this device): the lyrics' own chorus mark when the song has one,
 * else the loudest 15 s of the sound (mono RMS every 0.25 s, the window with the most energy, not in the first 12 % or
 * the last 8 %), moved to the strongest rise of loudness within 2 s of its start so it begins on a downbeat-ish onset;
 * else ~35 % into the song. Pure parts (findHook / onsetNear / chorusStart) are tested in mercuryHook.test.ts.
 */
import type { PlanetSongView, SongLyricLine } from '@obolo/shared';

export const HOOK_S = 15;
export const RMS_STEP_S = 0.25;
const KEY = (id: string) => `obolo.hook.${id}`;

/** the start of the first chorus line (a little before it), or null */
export function chorusStart(lyrics: readonly SongLyricLine[] | null | undefined): number | null {
  const c = lyrics?.find((l) => l.chorus && Number.isFinite(l.t));
  return c ? Math.max(0, c.t - 0.4) : null;
}

/** loudness every `step` seconds of a mono-mixed signal */
export function rmsOf(channels: readonly Float32Array[], rate: number, step = RMS_STEP_S): Float32Array {
  const hop = Math.max(1, Math.round(rate * step));
  const n = Math.floor((channels[0]?.length ?? 0) / hop);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const from = i * hop;
    // every 4th sample is plenty for loudness (and 4× quicker on a phone)
    for (let j = from; j < from + hop; j += 4) {
      let v = 0;
      for (const ch of channels) v += ch[j] ?? 0;
      v /= channels.length || 1;
      s += v * v;
    }
    out[i] = Math.sqrt(s / Math.ceil(hop / 4));
  }
  return out;
}

/** the strongest rise of loudness within ±`reach` seconds of `at` (seconds), else `at` */
export function onsetNear(rms: Float32Array, at: number, reach = 2, step = RMS_STEP_S): number {
  const c = Math.round(at / step);
  const r = Math.round(reach / step);
  let best = c;
  let bestRise = 0;
  for (let i = Math.max(1, c - r); i <= Math.min(rms.length - 1, c + r); i++) {
    const rise = rms[i] - rms[i - 1];
    if (rise > bestRise) {
      bestRise = rise;
      best = i;
    }
  }
  return best * step;
}

/** the loudest `len`-second window's start (seconds) in a loudness track, null when the song is too short */
export function findHook(rms: Float32Array, step = RMS_STEP_S, len = HOOK_S): number | null {
  const dur = rms.length * step;
  const w = Math.round(len / step);
  if (dur < len + 4 || w < 1) return null;
  const first = Math.floor((dur * 0.12) / step);
  const last = Math.floor((dur * 0.92 - len) / step);
  if (last < first) return Math.max(0, (dur - len) / 2);
  let sum = 0;
  for (let i = first; i < first + w; i++) sum += rms[i] ?? 0;
  let best = first;
  let bestSum = sum;
  for (let i = first + 1; i <= last; i++) {
    sum += (rms[i + w - 1] ?? 0) - (rms[i - 1] ?? 0);
    if (sum > bestSum) {
      bestSum = sum;
      best = i;
    }
  }
  const at = onsetNear(rms, best * step, 2, step);
  return Math.min(Math.max(0, at), Math.max(0, dur - len));
}

/** when nothing better is known: ~35 % into the song */
export const fallbackHook = (seconds: number | null | undefined) => (seconds && seconds > HOOK_S + 4 ? Math.min(seconds * 0.35, seconds - HOOK_S) : 0);

const mem = new Map<string, number>();
const busy = new Map<string, Promise<number>>();
/** one song is listened to at a time (a decoded song is big on a phone) */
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

/** a hook already known (no work): from the lyrics, memory or this device */
export function knownHook(song: Pick<PlanetSongView, 'id' | 'lyrics'>): number | null {
  return chorusStart(song.lyrics) ?? mem.get(song.id) ?? stored(song.id);
}

/**
 * the hook's start (seconds) — known at once when the lyrics mark a chorus or it was found before; otherwise the
 * sound is fetched and listened to once (one song at a time), and a failure falls back to ~35 %
 */
export function hookOf(song: Pick<PlanetSongView, 'id' | 'url' | 'seconds' | 'lyrics'>, ctx: BaseAudioContext | null): Promise<number> {
  const k = knownHook(song);
  if (k != null) return Promise.resolve(k);
  const run = busy.get(song.id);
  if (run) return run;
  const p = chain.then(async () => {
    if (!ctx) return fallbackHook(song.seconds);
    try {
      const res = await fetch(song.url, { mode: 'cors' });
      if (!res.ok) throw new Error(String(res.status));
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      const chans = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i));
      const at = findHook(rmsOf(chans, buf.sampleRate)) ?? fallbackHook(buf.duration);
      keep(song.id, at);
      return at;
    } catch {
      return fallbackHook(song.seconds);
    } finally {
      busy.delete(song.id);
    }
  });
  chain = p.catch(() => undefined);
  busy.set(song.id, p);
  return p;
}

export function _resetHooks() {
  mem.clear();
  busy.clear();
  chain = Promise.resolve();
}
