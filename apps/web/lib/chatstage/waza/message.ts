// Chat stage: what a message stores about stickers and styles (proposal; NOT yet in apps/core — see CHAT-STAGE.md "message schema"). It rides in the existing opaque `meta` (<= 2048 bytes) of a chat message,
// next to the old `mood` / `slot` / `marks`, so the server needs no migration and old clients keep working: they read `slot` (an emotion id) and ignore the rest.
//   meta.sticker = the id the sender chose (emotion id, 'dance-*' or a わざ id)   meta.style = the style id   meta.slot = the emotion an old client plays (derived: `oldSlotFor`)
//   meta.song.perf = the same two ids for a song (the dance is NOT fixed: choice or 'dance-auto'); meta.song.bpm / seconds / lines drive the beat clock, so both phones play the same performance.
import { oldSlotFor, resolveSticker, type Resolved } from './catalog';
import { resolveStyle, type StyleDef } from './style';
import type { Expr } from '@/lib/moonchat/adapter';

export const META_V = 2;
export type StageMeta = {
  v: 2;
  /** the sender's feeling of the words (the 2D chat's mood), the last fallback for everything below */
  mood?: string;
  /** the old chat's emotion id: what a client that does not know `sticker` plays (always present when `sticker` is) */
  slot?: string;
  sticker?: string;
  style?: string;
  song?: { v: 1; bpm: number; seconds: number; dance?: string; mood?: string; lines?: [number, number][]; perf?: { sticker?: string; style?: string } };
};
/** the zod shape the core would use (core-types/chat.ts `metaField` stays opaque; this is validated in a `chatStageMeta` refine, unknown keys are kept for forward compatibility) */
export const ZOD_SKETCH = `z.object({ v: z.literal(2), mood: z.string().max(24).optional(), slot: z.string().max(32).optional(), sticker: z.string().regex(/^[a-z][a-z0-9-]{1,31}$/).optional(), style: z.string().regex(/^[a-z][a-z0-9-]{1,31}$/).optional(),
  song: z.object({ v: z.literal(1), bpm: z.number().min(60).max(200), seconds: z.number().min(1).max(30), dance: z.string().max(32).optional(), mood: z.string().max(24).optional(), lines: z.array(z.tuple([z.number(), z.number()])).max(12).optional(), perf: z.object({ sticker: z.string().optional(), style: z.string().optional() }).optional() }).optional() }).passthrough()`;

const ID = /^[a-z][a-z0-9-]{1,31}$/;
const str = (x: unknown, max: number): string | undefined => (typeof x === 'string' && x.length <= max ? x : undefined);
const idOf = (x: unknown): string | undefined => (typeof x === 'string' && ID.test(x) ? x : undefined);
/** what the sender builds */
export function buildMeta(o: { sticker?: string; style?: string; mood?: string; song?: StageMeta['song'] }): StageMeta {
  const m: StageMeta = { v: META_V }; if (o.mood) m.mood = o.mood; if (o.sticker) { m.sticker = o.sticker; m.slot = oldSlotFor(o.sticker); } if (o.style && o.style !== 'futsuu') m.style = o.style; if (o.song) m.song = o.song; return m;
}
/** tolerant reader: anything malformed or unknown is dropped, never thrown (an old message has only `slot` / `mood`; a newer one may have fields this client does not know) */
export function parseMeta(raw: unknown): Pick<StageMeta, 'mood' | 'slot' | 'sticker' | 'style'> & { song?: StageMeta['song'] } {
  if (!raw || typeof raw !== 'object') return {}; const r = raw as Record<string, unknown>; const out: ReturnType<typeof parseMeta> = {};
  const mood = str(r.mood, 24); if (mood) out.mood = mood; const slot = str(r.slot, 32); if (slot) out.slot = slot; const sticker = idOf(r.sticker); if (sticker) out.sticker = sticker; const style = idOf(r.style); if (style) out.style = style;
  const s = r.song; if (s && typeof s === 'object') { const q = s as Record<string, unknown>; if (typeof q.bpm === 'number' && typeof q.seconds === 'number' && q.bpm >= 60 && q.bpm <= 200 && q.seconds > 0 && q.seconds <= 30) { const p = q.perf && typeof q.perf === 'object' ? (q.perf as Record<string, unknown>) : {}; out.song = { v: 1, bpm: q.bpm, seconds: q.seconds, dance: str(q.dance, 32), mood: str(q.mood, 24), perf: { sticker: idOf(p.sticker), style: idOf(p.style) } }; } }
  return out;
}
/** the receiver: what to play for a message. The sticker falls back to the old `slot`, then to the message's mood feeling, then neutral; the style falls back to ふつう (an unknown id, or a test style without the flag). */
export function playOf(raw: unknown, o: { testStyles?: boolean; hint?: Expr } = {}): { sticker: Resolved; style: StyleDef } {
  const m = parseMeta(raw); const sticker = resolveSticker(m.sticker ?? m.slot, o.hint); const known = !m.sticker || sticker.id === m.sticker; // an unknown new id: play the emotion of `slot`
  return { sticker: known ? sticker : resolveSticker(m.slot, o.hint), style: resolveStyle(m.style, o.testStyles) };
}
