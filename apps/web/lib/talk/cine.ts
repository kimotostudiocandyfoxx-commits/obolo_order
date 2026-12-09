import type { ChatMood } from './chatFx';

/**
 * client 2026-12-09 — 映像の質をもう一段上げる (the chat's cinematic pass, on top of the 演出ディレクター): each cut gets a
 * film look — a mood colour grade like an anime film, light (god rays, a lens glint on peaks, bloom on the hit words),
 * a lens-like depth of field when the camera pushes in, fine particles as the words land, a whisper of grain and
 * vignette — and a quality tier that drops the costly parts first on a phone that can't keep up. Pure (cine.test.ts).
 */

export type FxDial = 'calm' | 'normal' | 'strong';

/** what this device / setting can afford (the costly parts go first: DOF, bloom, grain; then rays and the flare) */
export interface CineTier {
  /** 0 = everything … 3 = the grade alone */
  level: 0 | 1 | 2 | 3;
  dof: boolean;
  bloom: boolean;
  grain: boolean;
  rays: boolean;
  flare: boolean;
  /** particles per landing line (0: none) */
  particles: number;
  /** the grade may animate between cuts (off: it snaps) */
  gradeMotion: boolean;
}

/**
 * The tier from the measured device (lite: the talk's own fps probe; fxTier: the shared adaptive quality's step,
 * 0 best), reduced motion and the 演出 dial.
 */
export function cineTierFor(o: { lite: boolean; fxTier?: number; reduced?: boolean; level: FxDial }): CineTier {
  const t = o.fxTier ?? 0;
  let level: CineTier['level'] = o.lite || t >= 3 ? 2 : t >= 1 ? 1 : 0;
  if (o.reduced || o.level === 'calm') level = 3;
  return {
    level,
    dof: level === 0,
    bloom: level === 0,
    grain: level === 0 && !o.reduced,
    rays: level <= 1,
    flare: level <= 1,
    particles: level === 0 ? 14 : level === 1 ? 8 : 0,
    gradeMotion: level <= 1,
  };
}

/** a film grade for one cut */
export interface Grade {
  id: string;
  /** a gradient laid over the stage in soft-light (top → bottom) */
  top: string;
  bottom: string;
  /** a second, colour-dodge-ish lift in the highlights (screen) */
  lift: string;
  /** 0..1 how strong (scaled by the dial) */
  strength: number;
  /** the stage's own contrast / saturation nudge (applied as a filter on the overlay's backdrop is too costly: we fake it with the vignette's depth) */
  vignette: number;
  /** a colour wash (blend: color) — how film grades pull the whole frame toward one hue (teal, magenta); none for warm cuts */
  wash?: string;
  /** a contrast push (blend: overlay, dark) — the shock cut's hard look */
  crush?: number;
}

const NEUTRAL: Omit<Grade, 'strength'> = { id: 'moon', top: 'rgba(120,140,255,.10)', bottom: 'rgba(10,14,50,.18)', lift: 'rgba(200,214,255,.05)', vignette: 0.32 };

const GRADES: Record<string, Omit<Grade, 'strength'>> = {
  // warm golden hour (joy, praise, celebration): warm light on the figures and the ground, the night sky stays blue
  golden: { id: 'golden', top: 'rgba(255,206,130,.10)', bottom: 'rgba(255,160,90,.20)', lift: 'rgba(255,214,150,.30)', vignette: 0.26 },
  // cool teal (sad, lonely): the frame pulled toward teal, a heavier vignette
  teal: { id: 'teal', top: 'rgba(70,180,210,.20)', bottom: 'rgba(14,34,80,.36)', lift: 'rgba(160,226,255,.08)', vignette: 0.5, wash: 'rgba(60,150,175,.30)' },
  // magenta haze (love, shy): a pink bloom over the speaker, a light magenta wash
  haze: { id: 'haze', top: 'rgba(255,130,205,.13)', bottom: 'rgba(160,70,180,.16)', lift: 'rgba(255,190,232,.30)', vignette: 0.3, wash: 'rgba(235,110,200,.11)' },
  // high contrast, cold (shock, surprise)
  shock: { id: 'shock', top: 'rgba(150,205,255,.22)', bottom: 'rgba(0,0,20,.44)', lift: 'rgba(255,255,255,.18)', vignette: 0.62, crush: 0.34 },
  // ember (anger, a shout)
  ember: { id: 'ember', top: 'rgba(255,90,60,.30)', bottom: 'rgba(60,0,20,.36)', lift: 'rgba(255,170,110,.16)', vignette: 0.54, wash: 'rgba(220,70,40,.14)', crush: 0.2 },
  // violet-cyan (mystic, magic)
  arcane: { id: 'arcane', top: 'rgba(150,120,255,.28)', bottom: 'rgba(30,150,200,.16)', lift: 'rgba(200,220,255,.18)', vignette: 0.36, wash: 'rgba(130,110,240,.12)' },
  // light and warm (comic)
  pop: { id: 'pop', top: 'rgba(255,214,140,.16)', bottom: 'rgba(255,150,190,.14)', lift: 'rgba(255,240,210,.14)', vignette: 0.2 },
};

const GRADE_OF_MOOD: Partial<Record<ChatMood, string>> = {
  joy: 'golden',
  celebrate: 'golden',
  praise: 'golden',
  laugh: 'pop',
  fail: 'pop',
  awkward: 'pop',
  moved: 'haze',
  shock: 'shock',
  surprise: 'shock',
  angry: 'ember',
  magic: 'arcane',
};

const GRADE_OF_FAMILY: Record<string, string> = {
  bright: 'golden',
  comic: 'pop',
  blue: 'teal',
  tender: 'haze',
  electric: 'shock',
  punch: 'ember',
  angry: 'ember',
  mystic: 'arcane',
};

/** the grade of a cut: the mood's first (a laugh is warm whatever the words' family), then the family, else the Moon's own */
/**
 * The film's own read of the words, for the two colours the chat moods don't name: love (magenta haze) and loneliness
 * (teal). Only the grade uses it — the lyric's family and fonts stay as they were.
 */
export type CineTone = 'love' | 'sad';
const LOVE_RE = /すき[なに]?人|好き[なに]?人|大すき|大好き|恋|会いたい|あいたい|ドキドキ|どきどき|ときめ|愛して|片思い|片想い|デート|♡|❤|💕|💗|😍|🥰/u;
const SAD_RE = /さみし|寂し|淋し|さびし|かなし|悲し|つら[いく]|辛[いく]|泣[いきく]|なみだ|涙|しょんぼり|落ち込|へこ[んむ]|元気(が)?ない|ひとりぼっち|ため息|ためいき|😢|😭|😞|🥺/u;
export function toneOf(text: string | null | undefined): CineTone | null {
  const t = text ?? '';
  if (SAD_RE.test(t)) return 'sad';
  if (LOVE_RE.test(t)) return 'love';
  return null;
}
const GRADE_OF_TONE: Record<CineTone, string> = { love: 'haze', sad: 'teal' };

function gradeIdOf(o: { family?: string | null; mood?: ChatMood | null; tone?: CineTone | null }): string | null {
  return (o.mood && GRADE_OF_MOOD[o.mood]) || (o.tone && GRADE_OF_TONE[o.tone]) || (o.family && GRADE_OF_FAMILY[o.family]) || null;
}

export function gradeFor(o: { family?: string | null; mood?: ChatMood | null; tone?: CineTone | null; peak?: boolean; level: FxDial }): Grade {
  const id = gradeIdOf(o);
  const g = id ? GRADES[id] : NEUTRAL;
  const base = o.level === 'strong' ? 0.74 : o.level === 'normal' ? 0.52 : 0.28; // round 2: つよめ is the default — 0.9 was a filter, not a grade
  const strength = id ? Math.min(1, base * (o.peak ? 1.12 : 1)) : base * 0.6;
  return { ...g, strength: Math.round(strength * 100) / 100 };
}

/** how many plain lines in a row keep the colour (a group's replies to one line: two voices, both in the same light) */
const CARRY_MAX = 2;
/** the scene's colour holds across plain answers: a neutral line keeps the last mood (an answer to 「合格した！」 stays golden) for CARRY_MAX lines, then lets it go */
export type MoodCarry = { family?: string | null; mood?: ChatMood | null; tone?: CineTone | null; carried?: number };
export function carryMood(prev: MoodCarry | null, next: MoodCarry): MoodCarry {
  // a whisper (「……悪くない。」) is the blue family by its delivery, not by its feeling: it doesn't wash a warm scene teal
  const neutral = (m: MoodCarry) => !gradeIdOf(m) || (gradeIdOf(m) === 'teal' && m.tone !== 'sad' && (!m.mood || m.mood === 'calm'));
  if (!neutral(next) || !prev || (prev.carried ?? 0) >= CARRY_MAX || neutral(prev)) return { family: next.family, mood: next.mood, tone: next.tone ?? null, carried: 0 };
  return { family: prev.family, mood: prev.mood, tone: prev.tone ?? null, carried: (prev.carried ?? 0) + 1 };
}

/** light shafts behind the speaker: the warm, tender and arcane cuts, and any peak at つよめ */
export function raysFor(o: { grade: string; peak: boolean; level: FxDial }): boolean {
  if (o.level === 'calm') return false;
  if (o.grade === 'golden' || o.grade === 'haze' || o.grade === 'arcane') return true;
  return o.peak && o.level === 'strong' && o.grade !== 'teal';
}

/** a lens glint on the punch: peaks at つよめ (not on sad or tender lines) */
export function flareFor(o: { peak: boolean; grade: string; level: FxDial }): boolean {
  return o.peak && o.level === 'strong' && o.grade !== 'teal' && o.grade !== 'haze';
}

/** the background's lens blur (px) for the camera's push: none at 1×, up to ~3 px in a close-up */
export function dofBlur(scale: number, extra: 'none' | 'slow' | 'punch' | string = 'none'): number {
  const push = Math.max(0, scale - 1) * 5.5 + (extra === 'punch' ? 1.4 : extra === 'slow' ? 0.9 : 0);
  return Math.round(Math.min(3.2, push) * 10) / 10;
}

/**
 * The rim light: a thin edge of light on the side away from where the camera looks (a back light, as in a film's
 * two-shot), tinted by the grade. `x` is the person's place, `aim` where the camera is looking (both 0..1 of the width).
 * The person the camera is on keeps the Moon's own side (top-left).
 */
export function rimFilter(o: { x: number; aim: number; grade: Pick<Grade, 'id' | 'lift'>; strength: number }): string {
  const d = o.x - o.aim;
  const dir = Math.abs(d) < 0.04 ? -1 : d < 0 ? -1 : 1;
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(o.grade.lift);
  const rgb = o.grade.id === 'moon' || !m ? '200,214,255' : `${m[1]},${m[2]},${m[3]}`;
  const a = Math.round((0.42 + 0.3 * Math.min(1, o.strength)) * 100) / 100;
  return `drop-shadow(${dir * 1.5}px -1.5px 0 rgba(${rgb},${a})) drop-shadow(${dir * 2}px 0 7px rgba(${rgb},${Math.round(a * 45) / 100})) saturate(.93) contrast(.97)`;
}

/** your own back view in the foreground: softer the nearer the camera pushes in (it's the nearest thing to the lens) */
export function backBlur(scale: number, base = 4.5): number {
  return Math.round(Math.min(base + 3, base + Math.max(0, scale - 1) * 9) * 10) / 10;
}

export type ParticleKind = 'sparkle' | 'ember' | 'petal' | 'drop' | 'ink' | 'mote';
/** the particles the words shed as they land, by the cut's grade */
export function particlesFor(grade: string): { kind: ParticleKind; colour: string } {
  switch (grade) {
    case 'golden':
      return { kind: 'sparkle', colour: '#ffe2a0' };
    case 'pop':
      return { kind: 'sparkle', colour: '#ffd0e6' };
    case 'haze':
      return { kind: 'petal', colour: '#ffb8da' };
    case 'teal':
      return { kind: 'drop', colour: '#b6e6ff' };
    case 'shock':
      return { kind: 'ink', colour: '#e8f4ff' };
    case 'ember':
      return { kind: 'ember', colour: '#ff9a5a' };
    case 'arcane':
      return { kind: 'mote', colour: '#cfc4ff' };
    default:
      return { kind: 'mote', colour: '#dfe6ff' };
  }
}

/**
 * The live step of the stage's own film tier (a 2-second fps window at a time): a slow window drops a level at once
 * (DOF / bloom / grain go first, then rays and the flare); three smooth windows in a row bring one back — never below
 * the floor the device started at (fxTier: 0 best).
 */
export function nextCineTier(s: { fxTier: number; ups: number; floor: number }, fps: number): { fxTier: number; ups: number; floor: number } {
  if (fps < 46) return { ...s, fxTier: Math.min(3, s.fxTier + 1), ups: 0 };
  if (fps >= 57) {
    const ups = s.ups + 1;
    if (ups >= 3 && s.fxTier > s.floor) return { ...s, fxTier: s.fxTier - 1, ups: 0 };
    return { ...s, ups };
  }
  return { ...s, ups: 0 };
}

/** a stable pseudo-random spread for n particles (seeded by the line, so a re-render keeps them) */
export function particleSpread(n: number, seed: number): { x: number; dx: number; dy: number; s: number; d: number }[] {
  let h = seed >>> 0 || 1;
  const r = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
  return Array.from({ length: n }, () => ({ x: Math.round(r() * 100), dx: Math.round((r() - 0.5) * 60), dy: Math.round(-24 - r() * 66), s: Math.round((0.5 + r() * 0.8) * 100) / 100, d: Math.round(r() * 700) }));
}
