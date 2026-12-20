import { beatRecipe, type ArmKind, type Backdrop, type FaceKind, type Particles } from '@/lib/talk/beatRecipe';
import { fxPlan, isLong, moodOf, strongOf, MOOD_COLOUR, type ChatMood, type ChatTextFx, type FxSettings } from '@/lib/talk/chatFx';
import { mangaRuns, type Run, type TypeLevel } from '@/lib/talk/mangaType';
import { speakSeconds, type MouthHold } from './mouth';

/**
 * The thin adapter between the Moon chat view and the old expression brain (lib/talk/chatFx, beatRecipe, mangaType — imported, never
 * edited): ONE pure function from {text, speaker, level, meta} to what the view draws. Rules only (no model, no network, no storage):
 * the same line gives the same plan on every phone. `meta` (the core's opaque JSON, ≤ 2,048 bytes) may carry the sender's own
 * mood; a bad or oversize meta is ignored, never an error.
 */
export type Level = Pick<FxSettings, 'gag' | 'show'>;
/** the viewer's dials: ふつう on the Moon (owner decision) */
export const MOON_LEVEL: Level = { gag: 'normal', show: 'normal' };

export type Expr = 'neutral' | 'happy' | 'wide' | 'soft' | 'sad' | 'angry';
export type Motion = 'none' | 'nod' | 'hop' | 'jolt' | 'sway' | 'shake' | 'tremble' | 'droop' | 'shrink';
export type MarkKind = 'heart' | 'sweat' | 'lines' | 'anger' | 'sparkle' | 'tears' | 'blush';

export type RenderPlan = {
  mood: ChatMood;
  colour: string;
  text: string;
  /** the typography: manga-style runs (ふつう = gentle, つよめ = strong, ひかえめ = none: one plain run) */
  runs: Run[];
  textFx: ChatTextFx | null;
  expr: Expr;
  /** how long the face keeps the feeling after the words (s) */
  exprHold: number;
  motion: Motion;
  /** flat marks by the head (no emoji, no glow) */
  marks: MarkKind[];
  hold: MouthHold | null;
  backdrop: Backdrop | null;
  particles: Particles | null;
  /** camera push-in (fraction of scale, 0 = none) and how it goes: a long line pushes slowly over the whole line */
  cam: { push: number; slow: boolean };
  seconds: number;
  long: boolean;
  /** 1 = a small reaction, 2 = notable (stage 1 never goes to 3) */
  ladder: 1 | 2;
  /** HOOKS for stage 2 (not drawn yet): arm swap, gag face art, cut-in band */
  hooks: { arms: ArmKind | null; gagFace: FaceKind | null; cutIn: boolean; gagWord: string | null };
};

const EXPR: Record<ChatMood, Expr> = { joy: 'happy', praise: 'happy', celebrate: 'happy', laugh: 'happy', magic: 'happy', moved: 'soft', surprise: 'wide', shock: 'wide', angry: 'angry', awkward: 'sad', fail: 'sad', calm: 'neutral' };
const MOTION: Record<ChatMood, Motion> = { joy: 'hop', praise: 'hop', celebrate: 'hop', laugh: 'shake', magic: 'sway', moved: 'sway', surprise: 'jolt', shock: 'jolt', angry: 'tremble', awkward: 'shrink', fail: 'droop', calm: 'nod' };
const MARKS: Partial<Record<ChatMood, MarkKind[]>> = { joy: ['sparkle'], praise: ['sparkle'], celebrate: ['sparkle'], magic: ['sparkle'], moved: ['tears', 'heart'], surprise: ['lines'], shock: ['lines', 'sweat'], angry: ['anger'], awkward: ['sweat', 'blush'], fail: ['sweat'], laugh: ['sparkle'] };
const HOLD: Partial<Record<ChatMood, MouthHold>> = { surprise: { v: 'o', amp: 1, s: 0.9 }, shock: { v: 'o', amp: 0.9, s: 1.1 }, laugh: { v: 'a', amp: 1, s: 0.6 }, celebrate: { v: 'wide', amp: 1, s: 0.8 } };
const BACKDROP: Partial<Record<ChatMood, Backdrop>> = { celebrate: 'celebrate', praise: 'celebrate', surprise: 'surprise', shock: 'storm', angry: 'storm', fail: 'storm', moved: 'love', joy: 'love', laugh: 'laugh', magic: 'magic' };
const HOLD_S: Record<Expr, number> = { neutral: 0, happy: 1.6, wide: 1.4, soft: 2.2, sad: 1.8, angry: 1.4 };

export const MOODS: readonly ChatMood[] = ['joy', 'surprise', 'moved', 'laugh', 'magic', 'celebrate', 'praise', 'shock', 'angry', 'awkward', 'fail', 'calm'];
export const META_MAX_BYTES = 2048;
export type MoonMeta = { v: 1; mood: ChatMood; lv: 1 | 2 };

/** the sender's own meta, if it is valid (else null: the rules decide) */
export function readMeta(meta: unknown): MoonMeta | null {
  if (!meta || typeof meta !== 'object') return null;
  try {
    if (new TextEncoder().encode(JSON.stringify(meta)).length > META_MAX_BYTES) return null;
  } catch {
    return null;
  }
  const m = meta as Record<string, unknown>;
  if (m.v !== 1 || typeof m.mood !== 'string' || !(MOODS as readonly string[]).includes(m.mood)) return null;
  return { v: 1, mood: m.mood as ChatMood, lv: m.lv === 2 ? 2 : 1 };
}

/** what the sender's phone puts in `meta` when it sends (a few bytes; the receiver may recompute it and gets the same) */
export function metaOf(p: Pick<RenderPlan, 'mood' | 'ladder'>): MoonMeta {
  return { v: 1, mood: p.mood, lv: p.ladder };
}

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17);
/** a small seeded random (the same line, the same choices) */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

export function renderPlan(i: { text: string; speaker: { id: string; name?: string }; level?: Level; meta?: unknown; now?: number }): RenderPlan {
  const level = i.level ?? MOON_LEVEL;
  const text = i.text ?? '';
  const meta = readMeta(i.meta);
  const mood: ChatMood = meta?.mood ?? moodOf(text);
  const strong = strongOf(text, mood);
  const ladder: 1 | 2 = meta ? meta.lv : strong ? 2 : 1;
  const calm = level.show === 'calm';
  const rand = seeded(hash(`${i.speaker.id}|${text}`));
  const fx = fxPlan({ text, kind: 'text', fromMe: false }, { ...level, now: i.now ?? 0, lastCutAt: 0, lastDramaAt: 0 });
  const recipe = beatRecipe(text, { level, ladder: ladder === 2 ? 'L2' : 'L1', rand });
  const long = isLong({ text, kind: 'text', fromMe: false });
  const expr = EXPR[mood];
  const typeLevel: TypeLevel | null = level.show === 'strong' ? 'manga' : level.show === 'normal' ? 'mild' : null;
  const backdrop = !calm && mood !== 'calm' && mood !== 'awkward' && (level.show === 'strong' || ladder === 2 || mood !== 'joy') ? (BACKDROP[mood] ?? null) : null;
  const marks = [...(MARKS[mood] ?? [])];
  if (recipe.face?.kind === 'blush' && !marks.includes('blush')) marks.push('blush');
  if (recipe.face?.kind === 'sweat' && !marks.includes('sweat')) marks.push('sweat');
  if (recipe.face?.kind === 'tears' && !marks.includes('tears')) marks.push('tears');
  return {
    mood,
    colour: MOOD_COLOUR[mood],
    text,
    runs: typeLevel ? mangaRuns(text, typeLevel) : [{ text, scale: 1, weight: 700 }],
    textFx: fx.textFx,
    expr,
    exprHold: HOLD_S[expr],
    motion: calm && mood !== 'calm' ? 'nod' : MOTION[mood],
    marks: level.gag === 'calm' ? marks.filter((m) => m === 'sparkle') : marks,
    hold: HOLD[mood] ?? null,
    backdrop,
    particles: recipe.particles?.kind ?? null,
    cam: { push: calm ? 0 : long ? 0.07 : ladder === 2 ? 0.12 : mood === 'calm' ? 0.03 : 0.06, slow: long },
    seconds: speakSeconds(text),
    long,
    ladder,
    hooks: { arms: recipe.arms?.kind ?? null, gagFace: recipe.face?.kind ?? null, cutIn: fx.cutIn, gagWord: fx.gag?.word ?? null },
  };
}

