import { z } from 'zod';

/**
 * 半月編 H2 (story P06/c01.md, M-R494 / M-R498): the 中級 art (HALF-S003), movie (HALF-S005) and book (HALF-S007) of
 * the tutorial — made once each (no 作り直す), while that step is open (halfMoon.ts canLearnHalf). Client 2026-12-11
 * (correction): they DO use mana, at the script's estimates (HALF_MANA) — only the remake is gone. The angles are chosen on cards: three for the art, the same three and 〔アップ〕 for
 * the movie's cuts (the script's note: アップ is the 4th).
 */
export const HALF_ANGLES = ['low', 'aerial', 'wide', 'close'] as const;
export type HalfAngle = (typeof HALF_ANGLES)[number];
export const HALF_ANGLE_JA: Record<HalfAngle, string> = { low: 'ローアングル', aerial: '空撮', wide: '引き', close: 'アップ' };
/** the art's three (HALF-S003) */
export const HALF_ART_ANGLES: readonly HalfAngle[] = ['low', 'aerial', 'wide'];
/** the label on a card → the angle (a voice answer said as the label works too) */
export function halfAngleOf(label: string | null | undefined): HalfAngle | null {
  const t = (label ?? '').replace(/\s/g, '');
  if (!t) return null;
  if (/ロー|下から|見上げ/.test(t)) return 'low';
  if (/空撮|空から|上から|ドローン/.test(t)) return 'aerial';
  if (/引き|遠く|ひき/.test(t)) return 'wide';
  if (/アップ|寄り|近く/.test(t)) return 'close';
  return null;
}
/** M-D001: one cut — painted with the 中級アート魔法, then moved by the 中級ムービー魔法 */
export const HALF_MOVIE_CUTS_MAX = 1;
/** the book's added manga pages (HALF-S007's note: 2〜4) */
export const HALF_MANGA_PAGES = { min: 2, max: 4 } as const;

/** 〔おまかせ〕 for the place (HALF-S003's examples) */
export const HALF_PLACE_OMAKASE = ['雪山のてっぺん', '夜の遊園地', '海の底の街'] as const;

/** POST /me/half/art: the place said (or おまかせ) and the angle → one GPT-Image-2.5 Sunburst picture */
export const HalfArtBody = z.object({ place: z.string().trim().min(1).max(120), angle: z.enum(['low', 'aerial', 'wide']) });
export type HalfArtBody = z.infer<typeof HalfArtBody>;
export interface HalfArtView {
  url: string;
  place: string;
  angle: HalfAngle;
}

/** POST /me/half/movie: the 中級 song's MV, made the usual way (the first trip's) — free in the trial */
export const HalfMovieBody = z.object({ songId: z.string().uuid() });
export type HalfMovieBody = z.infer<typeof HalfMovieBody>;
/** POST /me/half/movie/:id/cuts: one or two of its cuts painted again on Sunburst, each with its angle (same length) */
export const HalfCutsBody = z
  .object({ scenes: z.array(z.number().int().min(0).max(31)).min(1).max(HALF_MOVIE_CUTS_MAX), angles: z.array(z.enum(HALF_ANGLES)).min(1).max(HALF_MOVIE_CUTS_MAX) })
  .refine((b) => b.scenes.length === b.angles.length && new Set(b.scenes).size === b.scenes.length, 'one angle per cut');
export type HalfCutsBody = z.infer<typeof HalfCutsBody>;
/** M-D001: the 中級ムービー魔法 — which cut (the one painted with the 中級アート魔法) */
export const HalfAnimateBody = z.object({ scene: z.number().int().min(0).max(31) });
export type HalfAnimateBody = z.infer<typeof HalfAnimateBody>;

/** a page of the 中級 book: an MV cut (as it is) or an added manga page (its words laid on by the app, never painted) */
export type HalfBookBubble = { who: 'me' | 'bati2' | 'other'; text: string };
export type HalfBookPage = { kind: 'mv' | 'manga'; image: string; caption?: string; bubbles?: HalfBookBubble[]; sfx?: string; prompt?: string };

/** POST /me/half/book: the manga pages added before or after the MV (what the member said), the MV's cuts as context */
export const HalfBookBody = z.object({
  side: z.enum(['before', 'after']),
  said: z.string().trim().min(1).max(400),
  /** the MV's cuts, as words (their tags), so the added pages belong to the same story */
  context: z.array(z.string().max(300)).max(12).default([]),
});
export type HalfBookBody = z.infer<typeof HalfBookBody>;
export interface HalfBookView {
  pages: HalfBookPage[];
}
/** POST /me/half/book/page: one page painted again on Sunburst (〔1ページだけ中級にする〕) */
export const HalfBookPageBody = z.object({ prompt: z.string().trim().min(1).max(600) });
export type HalfBookPageBody = z.infer<typeof HalfBookPageBody>;

/**
 * the mana of each making (the script's table: アート ≈4, ムービー = the first trip's MV + 4 a cut, ブック 1〜2, a page
 * again on Sunburst ≈4). The movie's own MV is the 'mv' price of the live list.
 */
/**
 * M-D001 (client 2026-12-11): `animate` — the 中級ムービー魔法, ONE cut turned into ~5 s of real film on Runware's cheap
 * image-to-video (Seedance 1 class); its mana from the probe's real cost (docs/story/decisions-dev.md): Seedance 1.0 Pro
 * Fast (bytedance:2@2), 5 s at 864×480, measured $0.049005 (≈ ¥7.8) → 10 mana with the fee, the margin and its storage (9.2 rounded up)
 */
/** M-D001: the probe's measured cost of one 5-second clip (USD), checked against HALF_MANA.animate in the tests */
export const HALF_ANIMATE_USD = 0.049005;
export const HALF_MANA = { art: 4, cutEach: 4, animate: 10, book: 2, bookpage: 4 } as const;

/** the once keys: each 中級 making of the tutorial is made once (no 作り直す, M-R498) — charged as usual */
export const HALF_TRIALS = ['voice', 'art', 'song', 'movie', 'cuts', 'animate', 'book', 'bookpage'] as const;
export type HalfTrial = (typeof HALF_TRIALS)[number];
/** the step a trial belongs to (shared/halfMoon.ts HALF_MAGICS: voice 1, art 2, song 3, movie 4, book 6; H3/H4 add voice, song) */
export const HALF_TRIAL_STEP: Record<HalfTrial, number> = { voice: 1, art: 2, song: 3, movie: 4, cuts: 4, animate: 4, book: 6, bookpage: 6 };
