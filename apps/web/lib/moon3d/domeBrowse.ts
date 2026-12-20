import { snapFloor } from '@/lib/interior/ring';

/**
 * The seated view's collection browser (under the glass dome): FOLDERS stacked vertically, each folder a row of ROUND thumbnails
 * that slides sideways. Pure logic (layout / snapping / focus), no three.js: components/moon3d/DomeBrowser.ts draws it.
 *
 * Reused from Jupiter's interiors (lib/interior/ring.ts, components/interior/InteriorRoom.tsx):
 *   - a floor = a folder (vertical page snap, `snapFloor` is used as is: 70 px / flick thresholds, finger up = the next one)
 *   - the cover-flow WINDOW: only the ~7 works round the front are alive (WIN = 3), the front one ~15 % bigger, the far ones smaller and faded
 *   - the throw snap: nearest item after `vel * 0.22` (max 3 items), like snapRot (without the wrap: a folder is a line, not a loop)
 *   - tap a side work = bring it to the front; tap the front work = open it large
 * Units: angles in degrees as seen from the lying eye (45 deg up is straight ahead); sizes are angular sizes.
 */
export type BrowseKind = 'art' | 'song';
export type BrowseItem = { id: string; title: string; kind: BrowseKind; /** the picture (art) or the cover (song) */ imageUrl?: string; audioUrl?: string; author: string };
export type BrowseFolder = { id: string; kind: BrowseKind; title: string; /** which planet it was collected on ('own' = the user's own works) */ planet: 'jupiter' | 'mercury' | 'mars' | 'venus' | 'saturn' | 'own' | string; items: BrowseItem[] };
export interface CollectionSource { folders: BrowseFolder[] }

/** adapter point for the future core data (collect/folders, M3: apps/core works / plazas). Nothing calls the core yet. */
export type CoreFolderLike = { id: string; kind?: string; name: string; planet?: string; works: { id: string; title: string; cover?: string; audio?: string; authorName?: string; kind?: string }[] };
export function fromCoreFolders(rows: CoreFolderLike[]): CollectionSource {
  return {
    folders: rows.map((r) => {
      const k: BrowseKind = r.kind === 'song' ? 'song' : 'art';
      return {
        id: r.id, kind: k, title: r.name, planet: r.planet ?? (k === 'song' ? 'mercury' : 'jupiter'),
        items: r.works.map((w) => ({ id: w.id, title: w.title, kind: w.kind === 'song' || w.audio ? 'song' : 'art', imageUrl: w.cover, audioUrl: w.audio, author: w.authorName ?? '' })),
      };
    }),
  };
}

// ---- mock collection (lab): Jupiter art 40, Mercury songs 25, the user's own works 12, a Mars folder 16 ----
const ART_PICS = ['cover-moon', 'cover-sakura', 'cover-ocean', 'cover-forest', 'cover-candy', 'cover-dawn', 'cover-space', 'cover-city', 'cover-fire', 'cover-rain'].map((n) => `/art/${n}.jpg`)
  .concat(['/art/mercury-island.jpg', '/art/mars-sky-canyon.jpg', '/art/mars-sky-city.jpg', '/art/mars-studio.jpg', '/art/mercury-sea.jpg', '/art/saturn-island.webp']);
const CAST = ['bossg', 'brother', 'croco', 'ebi', 'freezy', 'gari', 'hatg', 'hipokin', 'ika', 'kaiser', 'kani', 'kimorin', 'longg', 'mikie', 'monban', 'onimonk', 'sapon', 'shari', 'sister', 'uni'];
const WHO = ['ミオ', 'ソラ', 'ハル', 'ナギ', 'リン', 'カイ', 'ユズ', 'レン', 'アオイ', 'モモ', 'シオン', 'ツムギ'];
const ART_T = ['あさやけ', 'ねむる森', 'ゆめの海', 'さくら道', 'ほしのまち', 'あめあがり', 'ひなた', 'つきのうえ', 'かくれんぼ', 'あまいくも'];
const SONG_T = ['ひかりのうた', 'ミルクの夜', 'ぽんぽん', 'ゆらゆら', 'とおい星', 'おひさま', 'ことり', 'さんぽ道', 'あおいろ', 'ねがいごと'];
export function mockCollection(nFolders = 3): CollectionSource {
  const art = (pre: string, n: number, off: number): BrowseItem[] => Array.from({ length: n }, (_, i) => ({ id: `${pre}${i}`, title: `${ART_T[(i + off) % ART_T.length]}${i >= ART_T.length ? ` ${Math.floor(i / ART_T.length) + 1}` : ''}`, kind: 'art', imageUrl: ART_PICS[(i + off) % ART_PICS.length], author: WHO[(i * 5 + off) % WHO.length] }));
  const songs: BrowseItem[] = Array.from({ length: 25 }, (_, i) => {
    const key = CAST[i % CAST.length], n = i >= CAST.length ? 3 : 2; // every cast member has jacket-2 / song-2 and jacket-3 / song-3
    return { id: `s${i}`, title: `${SONG_T[i % SONG_T.length]}${i >= SONG_T.length ? ` ${Math.floor(i / SONG_T.length) + 1}` : ''}`, kind: 'song', imageUrl: `/planets/cast/${key}/jacket-${n}.webp`, audioUrl: `/planets/cast/${key}/song-${n}.mp3`, author: WHO[(i * 7) % WHO.length] };
  });
  const all: BrowseFolder[] = [
    { id: 'jupiter-art', kind: 'art', title: '木星のえ', planet: 'jupiter', items: art('a', 40, 0) },
    { id: 'mercury-songs', kind: 'song', title: '水星のきょく', planet: 'mercury', items: songs },
    { id: 'own-works', kind: 'art', title: 'じぶんの作品', planet: 'own', items: art('o', 12, 3).map((it) => ({ ...it, author: 'あなた' })) },
    { id: 'mars-art', kind: 'art', title: '火星のえ', planet: 'mars', items: art('m', 16, 11) },
  ];
  return { folders: all.slice(0, Math.max(1, Math.min(4, Math.round(nFolders) || 3))) };
}

// ---- layout ----
export const BROWSE = {
  /** the front thumbnail's angular size and the gap between neighbours (true angle on the dome) */
  size: 17, gap: 2.4,
  /** the focused row's height above the gaze line (deg) and the row step */
  rowEl: 3, rowStep: 21,
  /** the window: items with |d| <= WIN are alive (7 meshes) */
  win: 3,
  /** at most this many rows alive (the focus +- 1, 2 while changing) */
  rowBufs: 4,
  /** the slot count per row */
  slots: 7,
  /** the row's gentle arc (deg per deg^2): the sides rise a little, like the glass rings seen from below */
  arc: 0.0007,
} as const;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const szAt = (t: number) => 1 - 0.18 * Math.min(t, 1) - 0.06 * Math.min(Math.max(t - 1, 0), 2);
/** x = the angle to the RIGHT of the gaze line on the screen, y = the angle ABOVE it (true angles seen from the lying eye, so a row is a straight horizontal line on the screen, plus a tiny arc) */
export type Pose = { x: number; y: number; size: number; alpha: number };
/** the pose of the item at offset d (items, float) from the front in a row whose centre is at elevation `rowEl`; `s` = the row's scale */
export function itemPose(d: number, rowEl: number, s: number, out: Pose = { x: 0, y: 0, size: 0, alpha: 0 }): Pose {
  const a = Math.abs(d), sg = d < 0 ? -1 : 1;
  // size: the front is the largest (Jupiter's front frame is ~15 % bigger than the next), then a slow shrink
  const B = BROWSE.size * s, g = BROWSE.gap * s;
  const size = B * szAt(a);
  // true angular distance along the row: half sizes + gaps between neighbours, linear in between
  const step1 = B * (szAt(0) + szAt(1)) * 0.5 + g, step2 = B * (szAt(1) + szAt(2)) * 0.5 + g;
  const ang = a <= 1 ? a * step1 : step1 + (a - 1) * step2;
  // the true angle along a circle of constant elevation = dAz * cos(el)
  const y = rowEl;
  out.x = sg * ang;
  out.y = y + BROWSE.arc * ang * ang;
  out.size = size;
  out.alpha = sm(BROWSE.win + 0.6, BROWSE.win - 0.9, a) * (1 - 0.22 * Math.min(a, 1) - 0.1 * Math.min(Math.max(a - 1, 0), 2));
  return out;
}
/** a folder row at offset e (rows, float) from the focused one: its height above the gaze line, scale, alpha (neighbours smaller, partly faded) */
export function rowPose(e: number, rowEl: number = BROWSE.rowEl, step: number = BROWSE.rowStep): { el: number; s: number; alpha: number } {
  const a = Math.abs(e);
  return { el: rowEl - e * step, s: 1 - 0.30 * Math.min(a, 1) - 0.05 * Math.max(0, Math.min(a, 2) - 1), alpha: sm(1.7, 0.9, a) * (1 - 0.5 * Math.min(a, 1)) + (a < 0.001 ? 0 : 0) };
}
/** responsive scale: a narrow (phone portrait) view gets smaller thumbnails so three still fit across (hfov in degrees) */
export const viewScale = (hfovDeg: number) => Math.min(1, Math.max(0.5, hfovDeg / 66));
/** the row spacing shrinks a little with the thumbnails so the label tabs still fit between rows */
export const rowStepFor = (scale: number) => BROWSE.rowStep * (0.7 + 0.3 * scale);

/** the cell of the shared atlas for a row buffer and an item: rows use (folder index mod rowBufs), items (index mod slots), so a sliding item keeps its cell */
export const cellOf = (folder: number, item: number) => (((folder % BROWSE.rowBufs) + BROWSE.rowBufs) % BROWSE.rowBufs) * BROWSE.slots + (((item % BROWSE.slots) + BROWSE.slots) % BROWSE.slots);
/** the item indexes alive for a (float) position in a folder of n: round(x) +- WIN, clipped to the folder */
export function windowOf(x: number, n: number): { from: number; to: number } {
  const c = Math.round(x);
  return { from: Math.max(0, c - BROWSE.win), to: Math.min(n - 1, c + BROWSE.win) };
}
/** the rows alive for a float focus f of n folders (|r - f| < 1.7: at most 4) */
export function rowsOf(f: number, n: number): { from: number; to: number } {
  return { from: Math.max(0, Math.ceil(f - 1.7)), to: Math.min(n - 1, Math.floor(f + 1.7)) };
}

// ---- snapping ----
/** where a folder row rests after a sideways drag: the nearest item after a short throw (vel in items/s), clipped (no loop) */
export function snapItem(x: number, vel: number, n: number): number {
  if (n <= 0) return 0;
  const want = Math.round(x + Math.max(-3, Math.min(3, vel * 0.22)));
  return Math.max(0, Math.min(n - 1, want));
}
/** the folder after a vertical drag (Jupiter's page snap; dy < 0 = finger up = the next folder, vel in px/ms) */
export const snapFolder = (cur: number, dyPx: number, velPx: number, n: number) => snapFloor(cur, dyPx, velPx, n);
/** a drag past the ends is resisted (rubber band), `over` in items */
export const rubber = (x: number, n: number) => (x < 0 ? x * 0.35 : x > n - 1 ? n - 1 + (x - (n - 1)) * 0.35 : x);
/** pixels per item / per folder at the screen (vertical fov in degrees, view height in px, the view scale) */
export const pxPerItem = (H: number, fovV: number, s: number) => Math.max(36, (H * (BROWSE.size * s + BROWSE.gap * s) * 0.9) / fovV);
export const pxPerFolder = (H: number, fovV: number, s: number) => Math.max(60, (H * rowStepFor(s)) / fovV);

/** exponential approach used for the slides (rate per second); reduced effects = a very fast approach, no flourish */
export const approach = (cur: number, target: number, rate: number, dt: number) => {
  const d = target - cur;
  if (Math.abs(d) < 0.0008) return target;
  return cur + d * (1 - Math.exp(-rate * dt));
};

// ---- the browse state (focus, positions); pure so it can be tested ----
export type BrowseState = { n: number; counts: number[]; f: number; tf: number; x: number[]; tx: number[] };
export const newState = (counts: number[], f0 = 0): BrowseState => ({ n: counts.length, counts, f: f0, tf: f0, x: counts.map(() => 0), tx: counts.map(() => 0) });
export const focusFolder = (s: BrowseState) => Math.max(0, Math.min(s.n - 1, Math.round(s.f)));
export const focusIndex = (s: BrowseState) => { const f = focusFolder(s); return Math.max(0, Math.min(s.counts[f] - 1, Math.round(s.x[f]))); };
export function stepFolder(s: BrowseState, dir: 1 | -1) { s.tf = Math.max(0, Math.min(s.n - 1, Math.round(s.tf) + dir)); }
export function stepItem(s: BrowseState, dir: 1 | -1) { const f = focusFolder(s); s.tx[f] = Math.max(0, Math.min(s.counts[f] - 1, Math.round(s.tx[f]) + dir)); }
/** bring the tapped work to the front: returns 'open' when it already is the front one */
export function tapItem(s: BrowseState, row: number, idx: number): 'open' | 'moved' | 'none' {
  if (row < 0 || row >= s.n || idx < 0 || idx >= s.counts[row]) return 'none';
  if (row !== focusFolder(s) || Math.round(s.tf) !== row) { s.tf = row; if (Math.abs(row - s.f) > 0.5) return 'moved'; }
  if (idx === Math.round(s.x[row]) && row === focusFolder(s)) return 'open';
  s.tx[row] = idx;
  return 'moved';
}
/** one frame of the easing (rate 0 = jump) */
export function tickState(s: BrowseState, dt: number, rate: number): boolean {
  let moving = false;
  const nf = rate > 0 ? approach(s.f, s.tf, rate, dt) : s.tf;
  if (nf !== s.f) { s.f = nf; moving = true; }
  for (let i = 0; i < s.n; i++) { const nx = rate > 0 ? approach(s.x[i], s.tx[i], rate * 1.15, dt) : s.tx[i]; if (nx !== s.x[i]) { s.x[i] = nx; moving = true; } }
  return moving;
}
