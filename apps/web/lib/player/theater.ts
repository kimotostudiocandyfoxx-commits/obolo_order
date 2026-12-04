import type { HomeWork } from '@obolo/shared';
import { MIKIE_DRILL_MV, MISAKO_MV } from '../onboarding/lap2/mars';
import { castAsset, castMv, castOfWork } from '../planetTemplate/castWorks';
import { isAudioUrl } from '../planetTemplate/five';
import { untimedLyrics, type LyricLine } from './bands';

/**
 * Client 2026-12-04 (the Mars home): a UFO tapped shows its work as before; 〔シアターで観る〕 sends the UFO off at
 * great speed (the warp) to its maker's theater, where the work plays in the M-R409 player (components/player). What
 * the theater plays for a work: a film (`video`, with its own sound unless `loopVideo` — a short silent loop under a
 * song), a song (`audio`), its picture (`pic`, also the blurred band behind), its title, its maker and the words.
 */
export interface TheaterSource {
  video: string | null;
  /** the film is a silent loop under the song (the Sushimon's short MVs) */
  loopVideo: boolean;
  audio: string | null;
  pic: string | null;
  title: string;
  maker: string;
  lyrics: LyricLine[];
  /** how long it is, when known (the words with no timing move on with it) */
  seconds: number | null;
}

/** what the theater plays for `work`, made by `maker` */
export function theaterOf(work: HomeWork, maker: string): TheaterSource {
  const cast = castOfWork(work)?.cast;
  const title = work.title || work.text || '';
  // M-R411 (D07-S003): MISAKO⭐︎'s new MV — her placeholder poster until it is made (MISAKO_MV)
  if (work.id === MISAKO_WORK_ID) {
    const mv = MISAKO_MV;
    return { video: mv.video, loopVideo: false, audio: mv.video ? null : mv.src, pic: mv.poster, title: mv.title, maker, lyrics: mv.lines.map((l) => ({ text: l.text })), seconds: mv.video || mv.src ? (work.seconds ?? null) : mv.holdSeconds };
  }
  if (cast?.key === 'mikie') {
    const mv = MIKIE_DRILL_MV;
    return { video: mv.video, loopVideo: false, audio: mv.video ? null : mv.src, pic: mv.poster, title: mv.title || title, maker, lyrics: mv.lines.map((l) => ({ text: l.text })), seconds: work.seconds ?? null };
  }
  if (cast) {
    const art = castAsset(cast.key, 'art.webp');
    return { video: castMv(cast), loopVideo: true, audio: castAsset(cast.key, 'song.mp3'), pic: art, title: cast.song || title, maker, lyrics: cast.lyrics.map(([t, text]) => ({ t, text })), seconds: work.seconds ?? null };
  }
  const audio = isAudioUrl(work.url);
  return {
    video: work.url && !audio ? work.url : null,
    loopVideo: false,
    audio: audio ? work.url : null,
    pic: work.thumbUrl ?? null,
    title,
    maker,
    // a member's MV keeps no words of its own yet: only words written over several lines are taken as lyrics
    lyrics: work.title && /\n/.test(work.text ?? '') ? untimedLyrics(work.text) : [],
    seconds: work.seconds ?? null,
  };
}

/** M-R411 (D07-S003): MISAKO⭐︎'s UFO on the story's Mars home — her new MV (a placeholder until it is made) */
export const MISAKO_WORK_ID = 'story-misako-mars';

/**
 * The theater tells the page it is open (a window event): the story's home must not go on by itself while a work is
 * being watched there (StorySaturnHome waits for it to close). `ended`: a work was watched to its end (its id).
 */
export const THEATER_EVENT = 'obolo:theater';
export interface TheaterSignal {
  open: boolean;
  ended?: string;
}
export function signalTheater(open: boolean, ended?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<TheaterSignal>(THEATER_EVENT, { detail: { open, ...(ended ? { ended } : {}) } }));
}

/**
 * M-R412 (client 2026-12-04): everyone has one theater — 「〇〇のシアター」. What it plays: the work that was tapped first,
 * then that person's other films (their Mars works), each once, in the order given (newest first).
 */
export function theaterList(first: HomeWork | null, others: readonly HomeWork[]): HomeWork[] {
  const out: HomeWork[] = first ? [first] : [];
  for (const w of others) if (!out.some((x) => x.id === w.id)) out.push(w);
  return out;
}

/** the warp is long the first time, short after (this visit, and remembered on this device when it can be) */
const WARP_SEEN_KEY = 'obolo.theaterWarp';
let warpSeen = false;
export const WARP_MS = { first: 700, again: 300 } as const;
export function warpMs(): number {
  if (warpSeen) return WARP_MS.again;
  try {
    if (window.localStorage.getItem(WARP_SEEN_KEY)) warpSeen = true;
  } catch {
    // no storage: this visit only
  }
  return warpSeen ? WARP_MS.again : WARP_MS.first;
}
export function markWarpSeen(): void {
  warpSeen = true;
  try {
    window.localStorage.setItem(WARP_SEEN_KEY, '1');
  } catch {
    // no storage: this visit only
  }
}
