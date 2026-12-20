import { isLong, moodOf, MOOD_COLOUR, MOOD_FX, type ChatMood, type ChatTextFx } from '@/lib/talk/chatFx';
import { mangaRuns, type Run } from '@/lib/talk/mangaType';
import { speakSeconds, type MouthHold } from './mouth';
import { isSlot } from './stickers';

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
  /** the sender's own per-phrase changes (data only, no UI yet): from `at` seconds into the line the slot is `slot` */
  slotMarks: { at: number; slot: Expr }[];
  /** the sender's sticker choice was explicit (meta.slot) */
  chosen: boolean;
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
/** `slot`: the sender's sticker for THIS message (auto-chosen or picked); `marks`: per-phrase changes (data only); `move`: RESERVED (special moves are deferred by the owner; never read) */
export type MoonMeta = { v: 1; mood: ChatMood; slot?: Expr; marks?: { at: number; slot: Expr }[]; move?: string };

/** the sender's own meta, if it is valid (else null: the rules decide). Unknown fields are dropped; a bad slot is just ignored */
export function readMeta(meta: unknown): MoonMeta | null {
  if (!meta || typeof meta !== 'object') return null;
  try {
    if (new TextEncoder().encode(JSON.stringify(meta)).length > META_MAX_BYTES) return null;
  } catch {
    return null;
  }
  const m = meta as Record<string, unknown>;
  if (m.v !== 1 || typeof m.mood !== 'string' || !(MOODS as readonly string[]).includes(m.mood)) return null;
  const marks = Array.isArray(m.marks) ? m.marks.filter((k): k is { at: number; slot: Expr } => !!k && typeof (k as { at: unknown }).at === 'number' && isFinite((k as { at: number }).at) && (k as { at: number }).at >= 0 && isSlot((k as { slot: unknown }).slot)).slice(0, 8) : undefined;
  return { v: 1, mood: m.mood as ChatMood, ...(isSlot(m.slot) ? { slot: m.slot } : {}), ...(marks?.length ? { marks } : {}) };
}

/** what the sender's phone puts in `meta` when it sends: the mood the rules found and the sticker slot used (a few bytes) */
export const metaOf = (p: Pick<RenderPlan, 'mood' | 'expr'>, slot?: Expr): MoonMeta => ({ v: 1, mood: p.mood, slot: slot ?? p.expr });

/** the sticker the mood rules pick for this text (the sender's AUTO choice; neutral when unsure) */
export const autoSlot = (text: string): Expr => renderPlan({ text, speaker: { id: '' } }).expr;

/** the slot showing `t` seconds into the line: the sender's per-phrase marks, else the line's slot while it holds, else neutral */
export function slotAt(p: Pick<RenderPlan, 'expr' | 'exprHold' | 'seconds' | 'slotMarks'>, t: number): Expr {
  if (t < 0) return 'neutral';
  let cur: Expr = p.expr;
  for (const k of p.slotMarks) if (t >= k.at) cur = k.slot;
  return t < p.seconds + p.exprHold || p.slotMarks.length ? cur : 'neutral';
}

export function renderPlan(i: { text: string; speaker: { id: string; name?: string }; meta?: unknown }): RenderPlan {
  const text = i.text ?? '';
  const meta = readMeta(i.meta);
  const mood: ChatMood = meta?.mood ?? moodOf(text);
  const long = isLong({ text, kind: 'text', fromMe: false });
  const auto: Expr = mood === 'calm' && THINKING.test(text) ? 'thinking' : EXPR[mood];
  const expr: Expr = meta?.slot ?? auto;
  return {
    mood,
    colour: MOOD_COLOUR[mood],
    text,
    runs: mangaRuns(text, 'mild'),
    textFx: MOOD_FX[mood],
    expr,
    slotMarks: meta?.marks ?? [],
    chosen: !!meta?.slot,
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
