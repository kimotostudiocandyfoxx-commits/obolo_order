import { ROCKET_SONG_URL, SATURN_MV_AUDIO_URL, SATURN_MV_VIDEO_URL } from '../media';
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
  /**
   * M-R398 (client 2026-12-02): a finished MV video under the subtitles instead of the still cuts (`cuts` empty). It
   * plays muted; `src` is its music alone, the clock it follows (as the songs of the still MVs)
   */
  video?: string;
  /** M-R398: where 〔スキップ〕 jumps (the video's own fade to black), when not the hold / `end` */
  skip?: number;
  /** M-R398: the member cards over the video (the Sushimon's roll call) */
  rollCards?: MvRollCard[];
  /** M-R398: the user's and the inviter's cut-outs drawn over the video (none: the video alone) */
  overlays?: MvOverlay[];
}

/** M-R398: one member card (design/mv-art/saturn-mv-spec.json roll_cards) */
export interface MvRollCard {
  s: number;
  e: number;
  num: string;
  name: string;
  en: string;
  /** the number block's colour, [r, g, b] */
  color: [number, number, number];
}

/** M-R398: the poses a member's MV cut-outs are painted in (6 as the user, `cheer` for when they are someone's inviter) */
export const MV_POSES = ['dance', 'jump', 'run', 'smile', 'surprised', 'wave', 'cheer'] as const;
export type MvPose = (typeof MV_POSES)[number];
/** a member's cut-outs by pose (missing ones are not drawn) */
export type MvPoseSet = Partial<Record<MvPose, string>>;

/**
 * M-R398: one place where the user or the inviter stands in the MV (spec `overlays`): from t0 to t1 (one cut), the
 * picture's centre at `x` and its feet at `bottom` (fractions of the 720x1280 frame), `height` of the frame tall
 */
export interface MvOverlay {
  who: 'user' | 'inviter';
  pose: MvPose;
  t0: number;
  t1: number;
  x: number;
  bottom: number;
  height: number;
  motion: 'still' | 'pop' | 'hop' | 'climb' | 'shake' | 'toward' | 'away' | 'fly';
}

export const MVS = {
  // the song itself stays out of the public repository (lib/onboarding/media.ts ROCKET_SONG_URL)
  rocket: { ...(rocket as unknown as Omit<MvData, 'src'>), src: ROCKET_SONG_URL },
  // M-R398 (client 2026-12-02): day 3's finished Saturn MV — the video played to its end (it fades to black itself; the
  // story goes on to D04-S003 then), the user's and the inviter's cut-outs and the subtitles drawn over it. Replaces
  // M-R366's placeholder still + song and M-R395's `end` at the old song's outro
  saturn: { ...(saturn as unknown as Omit<MvData, 'src' | 'video'>), src: SATURN_MV_AUDIO_URL, video: SATURN_MV_VIDEO_URL },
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
  return hold ?? (mv.end != null ? Math.min(mv.end, mv.duration) : mv.skip != null ? Math.min(mv.skip, mv.duration) : mv.duration);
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

/**
 * M-R398: the camera of each cut of the Saturn MV (spec `camera`): over the cut (u = 0..1) it zooms z = 1 + 0.05u and pans
 * by (-16u, -8u) px of a 1080x1920 plate; a point (x, y) of the frame at u = 0 moves to ((x - W/2 - pan_x)z + W/2,
 * (y - H/2 - pan_y)z + H/2) and sizes scale by z — the cut-outs move with it, so they stay on the ground
 */
export function mvCamera(u: number): { z: number; panX: number; panY: number } {
  const k = clamp01(u);
  return { z: 1 + 0.05 * k, panX: (-16 * k) / 1080, panY: (-8 * k) / 1920 };
}

const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;

/** where one cut-out is at second t (fractions of the frame: centre x, feet y, height), or null outside its cut */
export function overlayPlace(o: MvOverlay, t: number): { x: number; bottom: number; height: number } | null {
  if (t < o.t0 || t >= o.t1) return null;
  const u = clamp01((t - o.t0) / Math.max(0.001, o.t1 - o.t0));
  // spec motion_rules: still / pop / hop / climb / shake keep their size (no bounce); toward grows, away shrinks; fly
  // eases in from a little smaller and nearer the middle
  let { x, bottom, height } = o;
  if (o.motion === 'toward') {
    height *= 0.94 + 0.1 * u;
    bottom += 0.01 * u;
  } else if (o.motion === 'away') {
    height *= 1 - 0.12 * u;
    bottom -= 0.03 * u;
  } else if (o.motion === 'fly') {
    const e = easeOutCubic(Math.min(1, 1.4 * u));
    height *= 0.88 + 0.12 * e;
    x = 0.5 + (x - 0.5) * (0.92 + 0.08 * e);
  }
  const cam = mvCamera(u);
  return { x: (x - 0.5 - cam.panX) * cam.z + 0.5, bottom: (bottom - 0.5 - cam.panY) * cam.z + 0.5, height: height * cam.z };
}

/** the cut-outs on screen at second t whose pictures exist (a member without them: none, the video alone) */
export function overlaysAt(mv: MvData, t: number, poses: { user?: MvPoseSet | null; inviter?: MvPoseSet | null }): { o: MvOverlay; src: string; x: number; bottom: number; height: number }[] {
  const out: { o: MvOverlay; src: string; x: number; bottom: number; height: number }[] = [];
  for (const o of mv.overlays ?? []) {
    const src = poses[o.who]?.[o.pose];
    const at = src ? overlayPlace(o, t) : null;
    if (src && at) out.push({ o, src, ...at });
  }
  return out;
}

/** M-R398: the member card at second t — how far it has slid in (0..1, 0.28 s) and its opacity (out over 0.12 s), or null */
export function rollCardAt(mv: MvData, t: number): { card: MvRollCard; slide: number; opacity: number } | null {
  const card = (mv.rollCards ?? []).find((c) => t >= c.s && t < c.e);
  if (!card) return null;
  return { card, slide: easeOutCubic(clamp01((t - card.s) / 0.28)), opacity: clamp01((card.e - t) / 0.12) };
}
