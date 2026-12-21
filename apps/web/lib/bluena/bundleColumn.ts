/**
 * The expanded bundle COLUMN (owner 2026-12-21): tapping a bundle's round icon unfolds its items as a vertical column right next to the icon (on a hand-painted plate), tapping
 * the same icon folds it back. Shared by the compact sheet and the seated dome browser (the dome draws the same DOM column over the canvas, anchored to the icon's projected rect).
 * Pure: the state machine (one bundle open at a time, the gesture rules) and the geometry (which side / direction, size, clamp). Tested.
 */
export type Rect = { x: number; y: number; w: number; h: number };
export type Anchor = { x: number; y: number; size: number };
export const COLUMN = { maxFrac: 0.6, pad: 10, gap: 8, notch: 12, gutter: 8, unfoldMs: 200 } as const;

export type ColumnLayout = {
  x: number; y: number; w: number; h: number;
  /** which side of the icon the plate sits on */
  side: 'right' | 'left';
  /** 'down' = the plate hangs from the icon's top edge, 'up' = it grows upward from the icon's bottom edge */
  dir: 'down' | 'up';
  scrollable: boolean; contentH: number;
  /** the notch (the painted tab that joins the icon and the plate): its y inside the plate, and which edge it sits on */
  notchY: number; notchEdge: 'left' | 'right';
};
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Where the column goes. `bounds` = the visible area it may use (the rows area of the sheet, or the dome's screen), `headerH` = extra height at the top (the 'まるごと えらぶ' button).
 * Right of the icon when there is room, else LEFT; hanging down from the icon, else growing UP; never outside `bounds`; at most `maxFrac` of the area high (then it scrolls).
 */
export function columnLayout(a: { anchor: Anchor; count: number; itemSize: number; bounds: Rect; headerH?: number; maxFrac?: number }): ColumnLayout {
  const { anchor, bounds } = a, pad = COLUMN.pad, gap = COLUMN.gap;
  const w = a.itemSize + pad * 2 + COLUMN.gutter;
  const contentH = (a.headerH ?? 0) + Math.max(0, a.count) * a.itemSize + Math.max(0, a.count - 1) * gap + pad * 2;
  const h = Math.min(contentH, Math.max(a.itemSize + pad * 2, bounds.h * (a.maxFrac ?? COLUMN.maxFrac)));
  const right = bounds.x + bounds.w - (anchor.x + anchor.size) - COLUMN.notch, left = anchor.x - bounds.x - COLUMN.notch;
  const side: 'right' | 'left' = right >= w ? 'right' : left >= w ? 'left' : right >= left ? 'right' : 'left';
  const x = clamp(side === 'right' ? anchor.x + anchor.size + COLUMN.notch : anchor.x - COLUMN.notch - w, bounds.x, bounds.x + bounds.w - w);
  const hangY = anchor.y - pad * 0.5;
  const dir: 'down' | 'up' = hangY + h <= bounds.y + bounds.h ? 'down' : 'up';
  const y = clamp(dir === 'down' ? hangY : anchor.y + anchor.size - h + pad * 0.5, bounds.y, Math.max(bounds.y, bounds.y + bounds.h - h));
  const notchY = clamp(anchor.y + anchor.size / 2 - y, 16, Math.max(16, h - 16));
  return { x, y, w, h, side, dir, scrollable: contentH > h + 0.5, contentH, notchY, notchEdge: side === 'right' ? 'left' : 'right' };
}

// ---- the state machine ----
export type ColState = { open: string | null };
export const colIdle: ColState = { open: null };
/** tap a bundle icon: open it (any other one closes), tap the same one again: fold it back */
export const colToggle = (s: ColState, key: string): ColState => ({ open: s.open === key ? null : key });
export const colClose = (): ColState => colIdle;
/**
 * A gesture starts at a point. Inside the column nothing changes; OUTSIDE it the column closes at once and that same gesture goes on as the normal row / folder scroll;
 * a plain tap outside only closes it (`swallowTap`: the tap must not open or select anything under it).
 */
export function colGestureStart(s: ColState, inside: boolean): { state: ColState; swallowTap: boolean } {
  if (s.open === null || inside) return { state: s, swallowTap: false };
  return { state: colIdle, swallowTap: true };
}
export const pointInRect = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
/** the dome's 'pull past the edge to leave' is off while a column is open (and inside one) */
export const swipeLeaveAllowed = (s: ColState) => s.open === null;
/** how many of a bundle's members are selected (the small count on the bundle icon in send mode) and whether the whole bundle is selected */
export const selectedIn = (memberIds: readonly string[], bundleId: string, sel: readonly string[]) => ({ count: memberIds.filter((m) => sel.includes(m)).length, whole: sel.includes(bundleId) });
