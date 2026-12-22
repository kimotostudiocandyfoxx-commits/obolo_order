import type { CardItem } from './workCard';

/**
 * Pictures / videos from the phone into a chat (owner 12/21; MOCK ONLY: nothing is uploaded, the files stay local object URLs).
 * Pure rules here (tested); the browser work (decode, downscale + strip EXIF by re-encoding, video metadata) is in attachBrowser.ts.
 * Limits: up to 4 items; images <= 10 MB (re-encoded to <= 2048 px on the long edge); videos <= 50 MB and <= 60 s.
 */
/** LOCAL ACCEPTANCE of phone pictures / videos in the Bati chat (owner 12/22: both chats must be able to send them). ON in the lab / mock: the item appears as a sent bubble and in Bati's history and Bati's mock reply
 *  acknowledges it; NOTHING LEAVES THE DEVICE (see ATTACH_NETWORK_UPLOAD). When false: the Bati chat shows the tray but 'おくる' is disabled (BATI_GATED_JA). */
export const ALLOW_PHOTO_INPUT_TO_BATI = true;
/** LEGAL GATE for the real thing: sending a real photo (it may show a real person's face: a generation input) to a server or an LLM is not built and needs the legal checks L1 to L12
 *  (design/spec: the real-face pipeline). No network upload exists in this build; this stays false until a reviewed upload path exists. Documented in BATI-TALK-MAKE.md and ATTACHMENTS.md. */
export const ATTACH_NETWORK_UPLOAD = false;

export const ATTACH_MAX = 4;
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_MAX_S = 60;
export const IMAGE_LONG_EDGE = 2048;

export type AttachKind = 'image' | 'video';
export type AttachItem = { id: string; kind: AttachKind; name: string; size: number; durationS?: number; /** the picture's / video's size in px (for a frame that keeps its shape) */ w?: number; h?: number; /** the picture to show (the re-encoded image / a video frame) */ thumb: string; /** the playable / full local URL */ url: string };
export type Reject = 'type' | 'size' | 'long' | 'full';
export const REJECT_JA: Record<Reject, string> = { type: 'この ファイルは おくれないよ', size: 'おおきすぎる よ', long: 'ながすぎる よ', full: `いちどに ${ATTACH_MAX}こまでだよ` };
export const BATI_GATED_JA = 'いまは バティには おくれません';

const IMG = /^image\/(jpeg|png|webp|gif|heic|heif|avif)$/i;
const IMG_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i;
const VID = /^video\/(mp4|quicktime|webm|x-m4v|3gpp)$/i;
const VID_EXT = /\.(mp4|mov|m4v|webm|3gp)$/i;

export function classify(type: string, name: string): AttachKind | null {
  if (IMG.test(type) || (!type && IMG_EXT.test(name))) return 'image';
  if (VID.test(type) || (!type && VID_EXT.test(name))) return 'video';
  return null;
}
/** the file-level check (before decoding): type and size; the video's length is checked once the metadata is read */
export function checkFile(f: { type: string; name: string; size: number }): { kind: AttachKind } | { reject: Reject } {
  const kind = classify(f.type, f.name);
  if (!kind) return { reject: 'type' };
  if (kind === 'image' && f.size > IMAGE_MAX_BYTES) return { reject: 'size' };
  if (kind === 'video' && f.size > VIDEO_MAX_BYTES) return { reject: 'size' };
  return { kind };
}
export const checkDuration = (durationS: number): Reject | null => (durationS > VIDEO_MAX_S ? 'long' : null);
/** the scale that brings the long edge to <= IMAGE_LONG_EDGE (never enlarges) */
export const downscale = (w: number, h: number): { w: number; h: number } => {
  const k = Math.min(1, IMAGE_LONG_EDGE / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
};

export type Tray = { items: AttachItem[]; note: Reject | null };
export const emptyTray = (): Tray => ({ items: [], note: null });
export function addItem(t: Tray, it: AttachItem): Tray {
  if (t.items.length >= ATTACH_MAX) return { ...t, note: 'full' };
  return { items: [...t.items, it], note: null };
}
export const removeItem = (t: Tray, id: string): Tray => ({ items: t.items.filter((x) => x.id !== id), note: null });
export const rejectNote = (t: Tray, r: Reject): Tray => ({ ...t, note: r });
/** can the tray be sent here? the Bati chat is gated by ALLOW_PHOTO_INPUT_TO_BATI */
export function sendState(t: Tray, toBati: boolean, allowBati: boolean = ALLOW_PHOTO_INPUT_TO_BATI): { ok: boolean; note: string | null } {
  if (!t.items.length) return { ok: false, note: null };
  if (toBati && !allowBati) return { ok: false, note: BATI_GATED_JA };
  return { ok: true, note: null };
}
export const fmtDuration = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** the chat message: a work-card-like media card (thumbnail + a small kind mark), local only */
export const toCards = (items: readonly AttachItem[]): CardItem[] => items.slice(0, ATTACH_MAX).map((i) => ({ id: i.id, title: i.kind === 'video' ? `ビデオ ${fmtDuration(i.durationS ?? 0)}` : 'しゃしん', kind: 'art' as const, imageUrl: i.thumb, media: i.kind, ...(i.w && i.h ? { aspect: i.w / i.h } : {}), ...(i.size ? { bytes: i.size } : {}), ...(i.durationS ? { durationS: i.durationS } : {}), ...(i.kind === 'video' ? { videoUrl: i.url } : {}) }));
