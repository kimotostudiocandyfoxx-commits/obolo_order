import { isLong, moodOf, MOOD_COLOUR, MOOD_FX, type ChatMood, type ChatTextFx } from '@/lib/talk/chatFx';
import { mangaRuns, type Run } from '@/lib/talk/mangaType';
import { speakSeconds, type MouthHold } from './mouth';

/**
 * The thin adapter between the Moon chat view and the old expression brain (lib/talk/chatFx mood rules + mangaType, imported, never
 * edited): ONE pure function from {text, speaker, meta} to what the view draws. Owner decision 12/20: ONE curated look — no 演出 / ギャグ
 * levels, no escalation ladder, no arm swaps, no gag faces, no cut-ins. Rules only (no model, no network, no storage): the same line gives
 * the same plan on every phone. `meta` (the core's opaque JSON, <= 2,048 bytes) may carry the sender's own mood; a bad or oversize meta
 * is ignored, never an error. The viewer's only dial is local and lives in the view (エフェクト: ふつう / ひかえめ = reduced motion).
 */
/** the emotion slots a speaker can fill with their own stickers (lib/moonchat/stickers.ts) */
export type Expr = 'neutral' | 'happy' | 'laugh' | 'surprised' | 'sad' | 'angry' | 'shy' | 'thinking';
export type Motion = 'none' | 'nod' | 'hop' | 'jolt' | 'sway' | 'shake' | 'tremble' | 'droop' | 'shrink';
export type MarkKind = 'heart' | 'sweat' | 'lines' | 'anger' | 'sparkle' | 'tears' | 'blush';
export type Backdrop = 'celebrate' | 'storm' | 'love' | 'surprise' | 'magic' | 'laugh';

export type RenderPlan = {
  mood: ChatMood;
  colour: string;
  text: string;
  /** manga typography (the gentle level) */
  runs: Run[];
  textFx: ChatTextFx | null;
  expr: Expr;
  /** how long the face keeps the feeling after the words (s) */
  exprHold: number;
  motion: Motion;
  /** flat marks by the head (no emoji, no glow) */
  marks: MarkKind[];
  hold: MouthHold | null;
  /** only for the comparison switch ?backdrop=1; the Moon shows no mood backdrop */
  backdrop: Backdrop | null;
  /** camera push-in (fraction of scale); a long line pushes slowly over the whole line */
  cam: { push: number; slow: boolean };
  seconds: number;
  long: boolean;
};

const THINKING = /うーん|えーと|えっと|ううん|どうしよう|かな[？?]|だろう|考え/;
const EXPR: Record<ChatMood, Expr> = { joy: 'happy', praise: 'happy', celebrate: 'happy', magic: 'happy', laugh: 'laugh', moved: 'shy', surprise: 'surprised', shock: 'surprised', angry: 'angry', awkward: 'shy', fail: 'sad', calm: 'neutral' };
const MOTION: Record<ChatMood, Motion> = { joy: 'hop', praise: 'hop', celebrate: 'hop', laugh: 'shake', magic: 'sway', moved: 'sway', surprise: 'jolt', shock: 'jolt', angry: 'tremble', awkward: 'shrink', fail: 'droop', calm: 'nod' };
const MARKS: Partial<Record<ChatMood, MarkKind[]>> = { joy: ['sparkle'], praise: ['sparkle'], celebrate: ['sparkle'], magic: ['sparkle'], moved: ['tears', 'heart'], surprise: ['lines'], shock: ['lines', 'sweat'], angry: ['anger'], awkward: ['sweat', 'blush'], fail: ['sweat'], laugh: ['sparkle'] };
const HOLD: Partial<Record<ChatMood, MouthHold>> = { surprise: { v: 'o', amp: 1, s: 0.9 }, shock: { v: 'o', amp: 0.9, s: 1.1 }, laugh: { v: 'a', amp: 1, s: 0.6 }, celebrate: { v: 'wide', amp: 1, s: 0.8 } };
const BACKDROP: Partial<Record<ChatMood, Backdrop>> = { celebrate: 'celebrate', praise: 'celebrate', surprise: 'surprise', shock: 'storm', angry: 'storm', fail: 'storm', moved: 'love', joy: 'love', laugh: 'laugh', magic: 'magic' };
const HOLD_S: Record<Expr, number> = { neutral: 0, happy: 1.6, laugh: 1.4, surprised: 1.4, shy: 2.0, sad: 1.8, angry: 1.4, thinking: 1.8 };

export const MOODS: readonly ChatMood[] = ['joy', 'surprise', 'moved', 'laugh', 'magic', 'celebrate', 'praise', 'shock', 'angry', 'awkward', 'fail', 'calm'];
export const META_MAX_BYTES = 2048;
export type MoonMeta = { v: 1; mood: ChatMood };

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
  return { v: 1, mood: m.mood as ChatMood };
}

/** what the sender's phone puts in `meta` when it sends (a few bytes; the receiver may recompute it and gets the same) */
export const metaOf = (p: Pick<RenderPlan, 'mood'>): MoonMeta => ({ v: 1, mood: p.mood });

export function renderPlan(i: { text: string; speaker: { id: string; name?: string }; meta?: unknown }): RenderPlan {
  const text = i.text ?? '';
  const mood: ChatMood = readMeta(i.meta)?.mood ?? moodOf(text);
  const long = isLong({ text, kind: 'text', fromMe: false });
  const expr: Expr = mood === 'calm' && THINKING.test(text) ? 'thinking' : EXPR[mood];
  return {
    mood,
    colour: MOOD_COLOUR[mood],
    text,
    runs: mangaRuns(text, 'mild'),
    textFx: MOOD_FX[mood],
    expr,
    exprHold: HOLD_S[expr],
    motion: MOTION[mood],
    marks: [...(MARKS[mood] ?? [])],
    hold: HOLD[mood] ?? null,
    backdrop: mood === 'calm' || mood === 'awkward' ? null : (BACKDROP[mood] ?? null),
    cam: { push: long ? 0.07 : mood === 'calm' ? 0.03 : 0.08, slow: long },
    seconds: speakSeconds(text),
    long,
  };
}
