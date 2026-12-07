/**
 * A film's digest for 火星のショー (client 2026-12-07): the 5–8 s highlight that plays on a billboard of the UFO chase and
 * on the drive-in's sky screen — the films themselves are heavy, so the shows only ever play these.
 *
 * Found once per film and kept (in memory and on this device): the loudest DIGEST_S of its sound (mercuryHook's
 * findHook — mono RMS every 0.25 s, not in the first 12 % or the last 8 %, moved onto the nearest rise of loudness so it
 * starts on a hit); a film that cannot be listened to (no CORS, too short, decoding fails) starts ~30 % in. One film is
 * listened to at a time (a decoded film's sound is big on a phone). The pure parts are tested in marsDigest.test.ts.
 */
import { findHook, rmsOf, RMS_STEP_S } from './mercuryHook';

export const DIGEST_S = 7;
const KEY = (id: string) => `obolo.digest.${id}`;

/** when nothing better is known: ~30 % into the film (never past its last DIGEST_S) */
export function fallbackDigest(seconds: number | null | undefined): number {
  if (!seconds || !Number.isFinite(seconds) || seconds <= DIGEST_S + 4) return 0;
  return +Math.min(seconds * 0.3, seconds - DIGEST_S).toFixed(2);
}

/** the digest's start in a loudness track (seconds), else the ~30 % fallback for that length */
export function findDigest(rms: Float32Array, step = RMS_STEP_S): number {
  const dur = rms.length * step;
  return findHook(rms, step, DIGEST_S) ?? fallbackDigest(dur);
}

/** where a digest that started at `at` is now, `t` seconds after it began (it goes round, DIGEST_S long) */
export const digestTime = (at: number, t: number) => at + (((t % DIGEST_S) + DIGEST_S) % DIGEST_S);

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
export const knownDigest = (id: string): number | null => mem.get(id) ?? stored(id);

/**
 * the digest's start (seconds): known at once when found before; otherwise the sound (`url`: the film, or its song when
 * the picture is a loop) is fetched and listened to once, one film at a time; a failure falls back to ~30 %
 */
export function digestOf(f: { id: string; url: string | null; seconds?: number | null }, ctx: BaseAudioContext | null): Promise<number> {
  const k = knownDigest(f.id);
  if (k != null) return Promise.resolve(k);
  const run = busy.get(f.id);
  if (run) return run;
  const p = chain.then(async () => {
    if (!ctx || !f.url) return fallbackDigest(f.seconds);
    try {
      const res = await fetch(f.url, { mode: 'cors' });
      if (!res.ok) throw new Error(String(res.status));
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      const chans = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i));
      const at = findDigest(rmsOf(chans, buf.sampleRate));
      keep(f.id, at);
      return at;
    } catch {
      return fallbackDigest(f.seconds);
    } finally {
      busy.delete(f.id);
    }
  });
  chain = p.catch(() => undefined);
  busy.set(f.id, p);
  return p;
}

export function _resetDigests() {
  mem.clear();
  busy.clear();
  chain = Promise.resolve();
}
