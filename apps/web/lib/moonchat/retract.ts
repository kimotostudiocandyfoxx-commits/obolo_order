import type { ChatApi } from '@/lib/core/chat/types';

/**
 * UNSEND ("送信を取り消す"): the user's own past messages can be taken back (long-press a plate -> a small menu -> a second tap confirms). Pure state model + the one API seam.
 *   A retracted entry keeps its PLACE in the order but loses everything it said: no text, no lines, no picture, no cards (nothing of the original is retained in the displayed state).
 *   Only the user's own, delivered ('sent') text / picture / card entries can be retracted; the friend's lines never.
 *   `retractMessage` is the seam for the real API (today the mock's deleteMessage): async, ok or an error, so the view can restore the plate on failure.
 */
export type RetractEntry = {
  key: string;
  side: 'me' | 'them';
  kind: 'text' | 'image' | 'cards';
  status?: 'sending' | 'sent' | 'failed';
  msgId?: string;
  retracted?: boolean;
  /** a received item the user reported: its content is gone from the displayed state */
  reported?: boolean;
  /** when it was retracted (ms): the place-holder note shows for RETRACT_NOTE_MS from then, judged by timestamps (not by component timers) */
  retractedAt?: number;
  text?: string;
  chunks: unknown[];
  full?: unknown[];
  src?: string;
  cards?: unknown;
  marks?: unknown;
  slot?: string;
  undo?: boolean;
};
export const canRetract = (e: RetractEntry): boolean => e.side === 'me' && !e.retracted && e.status === 'sent' && !!e.msgId;
/** the entry as a placeholder: same key, same place, nothing of the content */
export function placeholderOf<E extends RetractEntry>(e: E, now = Date.now()): E {
  return { ...e, retracted: true, retractedAt: now, text: undefined, chunks: [], full: undefined, src: undefined, cards: undefined, marks: undefined, slot: undefined, undo: false };
}
/** retract one entry of the list: the new list (the entry replaced in place) and the original, for restoring if the server says no */
export function retractEntries<E extends RetractEntry>(list: readonly E[], key: string, now = Date.now()): { list: E[]; backup: E | null } {
  const i = list.findIndex((e) => e.key === key);
  if (i < 0 || !canRetract(list[i])) return { list: list.slice(), backup: null };
  const out = list.slice();
  out[i] = placeholderOf(list[i], now);
  return { list: out, backup: list[i] };
}
/** the server refused: the original is back in its place */
export function restoreEntry<E extends RetractEntry>(list: readonly E[], backup: E): E[] {
  const i = list.findIndex((e) => e.key === backup.key);
  if (i < 0) return list.slice();
  const out = list.slice();
  out[i] = backup;
  return out;
}
/** the index of the newest bubble entry (a text line or an attachment card) that still says something (a retracted or reported one is skipped: the bubble shows the one before it) */
export function lastLiveText<E extends RetractEntry>(list: readonly E[], accept: (e: E) => boolean = () => true): number {
  let at = -1;
  list.forEach((e, i) => { if ((e.kind === 'text' || e.kind === 'cards') && !e.retracted && !e.reported && accept(e)) at = i; });
  return at;
}
/** a list of raw messages without the retracted one (history rebuilt from it never shows the text again) */
export const withoutMessage = <M extends { id: string }>(msgs: readonly M[], id: string): M[] => msgs.filter((m) => m.id !== id);
export type RetractResult = { ok: true } | { ok: false; error: string };
/** the API seam: today the mock's deleteMessage; later the server call */
export async function retractMessage(api: Pick<ChatApi, 'deleteMessage'>, threadId: string, msgId: string): Promise<RetractResult> {
  try { await api.deleteMessage(threadId, msgId); return { ok: true }; } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'failed' }; }
}
/**
 * The quiet note 「送信を取り消しました」 stays RETRACT_NOTE_MS, then collapses (opacity, then height) for RETRACT_COLLAPSE_MS and is gone from the list. The entry itself stays in the model (`retracted`),
 * so the order, the last-text logic and a future server sync stay right and the text never comes back. Judged by timestamps: closing / reopening the history, or a hidden tab, cannot change it.
 */
export const RETRACT_NOTE_MS = 5000;
export const RETRACT_COLLAPSE_MS = 300;
export type NotePhase = 'note' | 'collapsing' | 'gone';
export function notePhase(e: Pick<RetractEntry, 'retracted' | 'retractedAt'>, now: number): NotePhase | null {
  if (!e.retracted) return null;
  const t = now - (e.retractedAt ?? now);
  return t < RETRACT_NOTE_MS ? 'note' : t < RETRACT_NOTE_MS + RETRACT_COLLAPSE_MS ? 'collapsing' : 'gone';
}
/** the next moment a note changes phase (ms timestamp) after `now`, or null when nothing is pending */
export function nextNoteChange(list: readonly Pick<RetractEntry, 'retracted' | 'retractedAt'>[], now: number): number | null {
  let next: number | null = null;
  for (const e of list) {
    if (!e.retracted || e.retractedAt == null) continue;
    for (const at of [e.retractedAt + RETRACT_NOTE_MS, e.retractedAt + RETRACT_NOTE_MS + RETRACT_COLLAPSE_MS]) if (at > now && (next == null || at < next)) next = at;
  }
  return next;
}
/** the long-press: how long it takes, how far a finger may move before it is a scroll instead */
export const LONG_PRESS = { ms: 450, feedbackMs: 140, slopPx: 8, confirmMs: 3000 } as const;
/** a press that moved more than the slop is not a long-press */
export const isLongPressMove = (dx: number, dy: number): boolean => Math.hypot(dx, dy) <= LONG_PRESS.slopPx;
