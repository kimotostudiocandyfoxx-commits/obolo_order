// Chat stage: the THREE sticker kinds and the one place that resolves a sticker id.
//   感情 (emotion): the old ids + the 8 emotion slots (sticker3d.ts) — a look (body reaction, mouth, marks).
//   ダンス (dance, "おどる" emotion stickers): the six dances of song.ts as selectable stickers — a looping pose on a beat clock.
//   わざ (waza): choreographed actions (waza/library.ts) — a script of 0.4 .. 4 s.
// Any id a client does not know falls back to the emotion of the message (`hint`), never to nothing. A style (style.ts) is a separate choice and combines with any of them.
import type { Expr } from '@/lib/moonchat/adapter';
import { DANCES, DANCE_JA, type Dance } from '@/lib/chatstage/song';
import { PACK_LOOKS, EMOTION_LOOKS, lookOf, type Look } from '@/lib/chatstage/sticker3d';
import { isSlot } from '@/lib/moonchat/stickers';
import { WAZA_LIST, wazaOf } from './library';
import type { WazaScript } from './types';

export type StickerKind = 'emotion' | 'dance' | 'waza';
export const DANCE_PREFIX = 'dance-';
export const AUTO_DANCE = 'dance-auto';
export const danceId = (d: Dance): string => `${DANCE_PREFIX}${d}`;
export const danceOfId = (id: string | null | undefined): Dance | null => { if (!id?.startsWith(DANCE_PREFIX)) return null; const d = id.slice(DANCE_PREFIX.length) as Dance; return DANCES.includes(d) ? d : null; };
export const isAutoDance = (id: string | null | undefined) => id === AUTO_DANCE;

export type Resolved =
  | { kind: 'emotion'; id: string; look: Look }
  | { kind: 'dance'; id: string; dance: Dance }
  | { kind: 'waza'; id: string; waza: WazaScript; /** the emotion look an old client (or a fallback) plays instead */ look: Look };
/** a sticker id -> what to play. Unknown ids (old / newer clients) and unknown わざ fall back to the emotion `hint` (the message's own feeling), then neutral. */
export function resolveSticker(id: string | null | undefined, hint?: Expr): Resolved {
  const w = wazaOf(id); if (w) return { kind: 'waza', id: w.id, waza: w, look: lookOf(undefined, w.expr ?? hint) };
  const d = danceOfId(id); if (d) return { kind: 'dance', id: id!, dance: d };
  const look = lookOf(id, hint); return { kind: 'emotion', id: id && (PACK_LOOKS[id] || (isSlot(id) && EMOTION_LOOKS[id])) ? id : look.id, look };
}
export const kindOf = (id: string | null | undefined): StickerKind => (wazaOf(id) ? 'waza' : danceOfId(id) || isAutoDance(id) ? 'dance' : 'emotion');
/** the emotion id an OLD client should use for this sticker (`meta.slot`): a わざ answers its feeling, a dance the happy one */
export function oldSlotFor(id: string | null | undefined): string { const r = resolveSticker(id); return r.kind === 'emotion' ? r.id : r.kind === 'waza' ? r.look.id : 'happy'; }

/** the picker entries that are not the old pack's art (the emotion ones come from pack.ts `stageStickers`) */
export type ExtraItem = { id: string; name: string; kind: 'dance' | 'waza'; glyph: string };
export const DANCE_ITEMS: ExtraItem[] = DANCES.map((d) => ({ id: danceId(d), name: DANCE_JA[d], kind: 'dance', glyph: d }));
export const AUTO_ITEM: ExtraItem = { id: AUTO_DANCE, name: 'おまかせ', kind: 'dance', glyph: 'auto' };
export const WAZA_ITEMS: ExtraItem[] = WAZA_LIST.map((w) => ({ id: w.id, name: w.ja, kind: 'waza', glyph: w.id }));
/** the voice row: emotions, then dances, then わざ (later: category tabs 感情 / わざ / 最近); the singing row starts with おまかせ (= the dance chosen by tempo and mood) */
export const rowOrder = (emotionIds: string[], singing: boolean): string[] => [...(singing ? [AUTO_DANCE] : []), ...emotionIds, ...DANCE_ITEMS.map((x) => x.id), ...WAZA_ITEMS.map((x) => x.id)];
export const extraItem = (id: string): ExtraItem | null => (id === AUTO_DANCE ? AUTO_ITEM : DANCE_ITEMS.find((x) => x.id === id) ?? WAZA_ITEMS.find((x) => x.id === id) ?? null);
