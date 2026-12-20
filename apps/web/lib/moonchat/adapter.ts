import { isLong, moodOf, MOOD_COLOUR, MOOD_FX, type ChatMood, type ChatTextFx } from '@/lib/talk/chatFx';
import { mangaRuns, type Run } from '@/lib/talk/mangaType';
import { speakSeconds, type MouthHold } from './mouth';
import { isStickerId } from './stickers';
import { charTimes, chunkText, scheduleEnd } from './chunks';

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
  /** the sticker (id) the line starts with: the sender's pick, else the mood rules' emotion */
  slotId: string;
  /** the sender's per-phrase changes, as TIMES: from `at` seconds into the line (the voice pace) the sticker is `slot` */
  slotMarks: { at: number; slot: string }[];
  /** how long the whole line takes to appear (s) */
  span: number;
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
/**
 * `slot`: the sender's sticker (an id: one of the 8 emotion names or a pack id) for THIS message; `marks`: per-phrase changes — from
 * character `at` of the text the sticker is `slot` (at most MAX_MARKS); `move`: RESERVED (special moves are deferred; never read).
 */
export type Mark = { at: number; slot: string };
export type MoonMeta = { v: 1; mood: ChatMood; slot?: string; marks?: Mark[]; move?: string };
export const MAX_MARKS = 12;
const MAX_CHARS = 2000;

/** the sender's own meta, if it is valid (else null: the rules decide). Unknown fields are dropped; a bad slot is just ignored; marks are sorted, deduplicated and capped */
export function readMeta(meta: unknown): MoonMeta | null {
  if (!meta || typeof meta !== 'object') return null;
  try {
    if (new TextEncoder().encode(JSON.stringify(meta)).length > META_MAX_BYTES) return null;
  } catch {
    return null;
  }
  const m = meta as Record<string, unknown>;
  if (m.v !== 1 || typeof m.mood !== 'string' || !(MOODS as readonly string[]).includes(m.mood)) return null;
  const marks = cleanMarks(m.marks);
  return { v: 1, mood: m.mood as ChatMood, ...(isStickerId(m.slot) ? { slot: m.slot } : {}), ...(marks.length ? { marks } : {}) };
}
/** valid marks only (integer position 0..2000, a sticker id), sorted by position, one per position, at most MAX_MARKS */
export function cleanMarks(x: unknown): Mark[] {
  if (!Array.isArray(x)) return [];
  const out = new Map<number, Mark>();
  for (const k of x) {
    const at = (k as { at?: unknown })?.at;
    const slot = (k as { slot?: unknown })?.slot;
    if (typeof at === 'number' && Number.isInteger(at) && at >= 0 && at <= MAX_CHARS && isStickerId(slot)) out.set(at, { at, slot });
  }
  return [...out.values()].sort((a, b) => a.at - b.at).slice(0, MAX_MARKS);
}

/** what the sender's phone puts in `meta` when it sends: the mood the rules found, the sticker used and the per-phrase marks (a few dozen bytes) */
export const metaOf = (p: Pick<RenderPlan, 'mood' | 'expr'>, slot?: string, marks?: Mark[]): MoonMeta => {
  const mk = cleanMarks(marks ?? []);
  return { v: 1, mood: p.mood, slot: slot ?? p.expr, ...(mk.length ? { marks: mk } : {}) };
};

/** the sticker the mood rules pick for this text (the sender's AUTO choice; neutral when unsure) */
export const autoSlot = (text: string): Expr => renderPlan({ text, speaker: { id: '' } }).expr;

/** the sticker id showing `t` seconds into the line: the sender's marks (as times), else the line's sticker while it holds, else neutral */
export function slotAt(p: Pick<RenderPlan, 'slotId' | 'exprHold' | 'span' | 'slotMarks'>, t: number): string {
  if (t < 0) return 'neutral';
  let cur = p.slotId;
  for (const k of p.slotMarks) if (t >= k.at) cur = k.slot;
  return t < p.span + p.exprHold ? cur : 'neutral';
}

export function renderPlan(i: { text: string; speaker: { id: string; name?: string }; meta?: unknown; /** the chunk size the chat plays it in (the marks' times follow it) */ chunkMax?: number }): RenderPlan {
  const text = i.text ?? '';
  const meta = readMeta(i.meta);
  const mood: ChatMood = meta?.mood ?? moodOf(text);
  const long = isLong({ text, kind: 'text', fromMe: false });
  const auto: Expr = mood === 'calm' && THINKING.test(text) ? 'thinking' : EXPR[mood];
  const expr: Expr = auto;
  const chunks = chunkText(text, i.chunkMax ?? 44);
  const at = charTimes(chunks);
  return {
    mood,
    colour: MOOD_COLOUR[mood],
    text,
    runs: mangaRuns(text, 'mild'),
    textFx: MOOD_FX[mood],
    expr,
    slotId: meta?.slot ?? auto,
    slotMarks: (meta?.marks ?? []).filter((k) => k.at < [...text].length).map((k) => ({ at: at(k.at), slot: k.slot })),
    span: Math.max(speakSeconds(text), scheduleEnd(chunks)),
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
