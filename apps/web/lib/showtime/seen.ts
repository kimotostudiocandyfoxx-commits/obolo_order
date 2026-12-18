import { FRESH_H, HOUR_MS, type SeenMap } from './queue';

/**
 * Which Showtime posts this viewer has already seen (id -> when), so new / unseen posts come first next time. Local mock (localStorage)
 * until the server keeps it. Entries older than the 88 h window (plus a day) are dropped: those posts cannot play any more.
 */
const KEY = 'showtime-seen-v1';
export const SEEN_MAX = 2000;

export function pruneSeen(m: SeenMap, now: number): SeenMap {
  const keep = Object.entries(m)
    .filter(([, t]) => typeof t === 'number' && now - t < (FRESH_H + 24) * HOUR_MS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, SEEN_MAX);
  return Object.fromEntries(keep);
}

export function loadSeen(now = Date.now()): SeenMap {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? pruneSeen(raw as SeenMap, now) : {};
  } catch {
    return {};
  }
}

export function markSeen(m: SeenMap, id: string, now = Date.now()): SeenMap {
  const next = { ...m, [id]: now };
  try {
    localStorage.setItem(KEY, JSON.stringify(pruneSeen(next, now)));
  } catch {
    /* private window: this session still remembers */
  }
  return next;
}

export function resetSeen() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to reset */
  }
}
