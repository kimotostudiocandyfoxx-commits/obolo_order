/**
 * Motion-sticker playback helpers (design/spec/moon-core/MOTION-STICKERS.md): a decoded-sheet cache capped at 8 (LRU; ~9 MiB each) and the
 * rule for what plays. Sheets are fetched only when they will play; reduced effects / light mode / a failed load show the still.
 */
export const SHEET_CACHE_CAP = 8;

/** LRU order after touching `key` (most recent last); returns the new order and the keys to drop */
export function lruTouch(order: readonly string[], key: string, cap: number = SHEET_CACHE_CAP): { order: string[]; drop: string[] } {
  const o = order.filter((k) => k !== key);
  o.push(key);
  const drop = o.length > cap ? o.splice(0, o.length - cap) : [];
  return { order: o, drop };
}

/** whether a motion slot animates now: not when effects are reduced, not over the playing cap, not once skipped */
export function shouldPlayMotion(o: { calm: boolean; skipped: boolean; playing: number; cap?: number }): boolean {
  return !o.calm && !o.skipped && o.playing < (o.cap ?? 6);
}

/** where the playing sticker is in its clip: the frame (once: holds the last; loop: repeats) and whether it is over */
export function motionClock(slot: { frames: number; durationMs: number; loop: boolean }, tMs: number): { frame: number; done: boolean } {
  if (slot.frames <= 1 || slot.durationMs <= 0) return { frame: 0, done: true };
  const t = Math.max(0, tMs);
  const done = !slot.loop && t >= slot.durationMs;
  const k = Math.floor((t / slot.durationMs) * slot.frames);
  return { frame: slot.loop ? k % slot.frames : Math.min(k, slot.frames - 1), done };
}

const sheets = new Map<string, HTMLImageElement>();
let order: string[] = [];
/** the decoded sheet for a url (cached, at most SHEET_CACHE_CAP alive); resolves null if it cannot load */
export function loadSheet(url: string): Promise<HTMLImageElement | null> {
  const hit = sheets.get(url);
  if (hit) {
    order = lruTouch(order, url).order;
    return Promise.resolve(hit);
  }
  return new Promise((res) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      const t = lruTouch(order, url);
      order = t.order;
      for (const d of t.drop) sheets.delete(d);
      sheets.set(url, im);
      res(im);
    };
    im.onerror = () => res(null);
    im.src = url;
  });
}
