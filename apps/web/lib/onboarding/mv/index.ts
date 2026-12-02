import { ROCKET_SONG_URL, SATURN_SONG_URL } from '../media';
import rocket from './rocket.json';
import saturn from './saturn.json';

/**
 * Story MVs as painted still cuts (client decision M-R358, 2026-11-29): a song plays whole and its pictures change on the
 * song's own clock — each cut slowly zooms (Ken Burns), cuts cross-fade, a white flash / a shake where marked, and the
 * lyrics before the chorus come up as film subtitles. A cut marked `hold` is the last one: from its second the MV's job
 * is done and the story goes on over it while the song plays out (the `mv` step ends there; `mvend` waits for the song).
 *
 * One JSON per MV in this folder (the cut list the story session hands over, design/story/<id>-mv.json, with the
 * pictures' web names); the player is components/story/MvPlayer.tsx. Pure timing here, so it can be tested.
 */
export interface MvCut {
  /** start (s from the song's start) */
  t: number;
  /** picture name under `base` (.webp) */
  image: string;
  /** scale at the cut's start and end */
  zoom: [number, number];
  /** a white flash at the cut's start, fading over this many seconds */
  flash?: number;
  /** [amplitude in px of a 1080-wide frame, seconds] — a shake at the cut's start that dies down */
  shake?: [number, number];
  /** the last cut: it stays, and the story goes on over it */
  hold?: boolean;
}
export interface MvSubtitle {
  s: number;
  e: number;
  text: string;
}
export interface MvData {
  id: string;
  title: string;
  /** the song (decoded and played on the story's audio context) */
  src: string;
  duration: number;
  crossfade: number;
  fadeIn: number;
  base: string;
  cuts: MvCut[];
  subtitles: MvSubtitle[];
  /**
   * M-R395 (client 2026-12-02): the second the MV stops before the song's end (the Saturn song's outro is not used): from
   * here the picture and the song fade out together over `fadeOut` seconds, and the MV is over (the story goes on)
   */
  end?: number;
  /** with `end`: the fade's length (s; default END_FADE) */
  fadeOut?: number;
  /** the sung lines as the script writes them (the song carries them; story-sync counts them as played) */
  sung: { who: string; text: string }[];
}

export const MVS = {
  // the song itself stays out of the public repository (lib/onboarding/media.ts ROCKET_SONG_URL)
  rocket: { ...(rocket as unknown as Omit<MvData, 'src'>), src: ROCKET_SONG_URL },
  // M-R366: day 3's Saturn rocket song — one placeholder still for the whole song until its video exists (no `hold` cut:
  // the story goes on when the song has ended or is skipped). M-R395: it stops at the outro (`end`, after 「土星だーーー！」)
  saturn: { ...(saturn as unknown as Omit<MvData, 'src'>), src: SATURN_SONG_URL },
} satisfies Record<string, MvData>;
export type MvId = keyof typeof MVS;

export const mvImage = (mv: MvData, name: string) => `${mv.base}${name}.webp`;

/** M-R395: how long the picture and the song take to fade out at `end` (s) */
export const END_FADE = 1.6;

/** the second the MV is over: its `end` and the fade after it (M-R395), else the song's end */
export function endAt(mv: MvData): number {
  return mv.end != null ? Math.min(mv.duration, mv.end + (mv.fadeOut ?? END_FADE)) : mv.duration;
}

/** M-R395: how far the fade-out at `end` has gone at second t (0 before it, 1 once over); 0 for an MV played whole */
export function endFade(mv: MvData, t: number): number {
  if (mv.end == null) return 0;
  const f = mv.fadeOut ?? END_FADE;
  return f > 0 ? clamp01((t - mv.end) / f) : t >= mv.end ? 1 : 0;
}

/** the cut on screen at second t (the last one that has started; the first before it starts) */
export function cutAt(mv: MvData, t: number): number {
  let k = 0;
  for (let j = 0; j < mv.cuts.length; j++) if (mv.cuts[j].t <= t + 1e-9) k = j;
  return k;
}

/** the second the story goes on over the last picture (the `hold` cut), or the MV's end (M-R395: its `end`'s fade) */
export function holdAt(mv: MvData): number {
  return mv.cuts.find((c) => c.hold)?.t ?? endAt(mv);
}

/** where 〔スキップ〕 jumps: the hold, or (an MV with an `end`) the start of its fade-out, so it still fades (M-R395) */
export function skipTo(mv: MvData): number {
  const hold = mv.cuts.find((c) => c.hold)?.t;
  return hold ?? (mv.end != null ? Math.min(mv.end, mv.duration) : mv.duration);
}

export const isHolding = (mv: MvData, t: number) => t >= holdAt(mv);

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x * x * (3 - 2 * x);

/** how one cut looks at second t: its scale, its shake offset (% of the frame) */
export function cutLook(mv: MvData, k: number, t: number): { scale: number; dx: number; dy: number } {
  const c = mv.cuts[k];
  const end = c.hold ? mv.duration : (mv.cuts[k + 1]?.t ?? mv.duration) + mv.crossfade;
  const p = ease(clamp01((t - c.t) / Math.max(0.1, end - c.t)));
  const scale = c.zoom[0] + (c.zoom[1] - c.zoom[0]) * p;
  let dx = 0;
  let dy = 0;
  const local = t - c.t;
  if (c.shake && local >= 0 && local < c.shake[1]) {
    const amp = (c.shake[0] / 1080) * 100 * (1 - local / c.shake[1]);
    dx = amp * Math.sin(local * 71);
    dy = amp * Math.cos(local * 53);
  }
  return { scale, dx, dy };
}

/** what is on screen at second t: the cut, the one under it while it cross-fades in (and its opacity), the flash */
export function mvFrame(mv: MvData, t: number): { cut: number; under: number | null; alpha: number; flash: number; black: number } {
  const cut = cutAt(mv, t);
  const c = mv.cuts[cut];
  const local = t - c.t;
  const fade = cut === 0 ? mv.fadeIn : mv.crossfade;
  const alpha = fade > 0 ? clamp01(local / fade) : 1;
  const under = cut > 0 && alpha < 1 ? cut - 1 : null;
  const flash = c.flash && local >= 0 && local < c.flash ? 1 - local / c.flash : 0;
  // the first cut comes up out of black
  const black = cut === 0 ? 1 - alpha : 0;
  return { cut, under, alpha, flash, black };
}

/** the subtitle at second t and its opacity (a short fade in and out), or null */
export function subtitleAt(mv: MvData, t: number, fade = 0.12): { text: string; opacity: number } | null {
  const l = mv.subtitles.find((x) => t >= x.s && t < x.e);
  if (!l) return null;
  return { text: l.text, opacity: clamp01(Math.min((t - l.s) / fade, (l.e - t) / fade)) };
}
