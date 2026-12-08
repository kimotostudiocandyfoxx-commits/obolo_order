import type { SongLyricLine, WorkTags } from '@obolo/shared';
import { clamp, lerpPts, type AllowedArea } from './layout';
import { makeBody, type FigureMotion } from './motion';
import { setsOn } from './setMode';
import { liftForBati } from './viewport';

/**
 * 水星（handoff docs/handoff/planets-02-mercury.md; prototype design/home/template.html setupMer / makeSh / popSh / playM /
 * vinyl / kinTitle / lyricsStart): the numbers and rules of Mercury's home, its songs and its sky (tested in mercury.test.ts).
 */

// --- §1 the ships on the sea ----------------------------------------------------------------------------------------

/** one lane: its height on the screen (fraction), the ships' size there, the row (0 back, 1 middle, 2 front) */
export type Lane = readonly [y: number, size: number, row: 0 | 1 | 2];

/** the prototype's MSLOT: back 2, middle 3, front 2 = seven ships (M-R280), smaller toward the back */
export const MSLOT: readonly Lane[] = [
  [0.6, 0.5, 0],
  [0.62, 0.5, 0],
  [0.69, 0.78, 1],
  [0.72, 0.78, 1],
  [0.75, 0.78, 1],
  [0.83, 1.08, 2],
  [0.88, 1.08, 2],
];
export const MERCURY_MAX = MSLOT.length;
/** where each lane's ship starts across the screen (fraction) */
export const MSLOT_X = [0.2, 0.62, 0.12, 0.48, 0.84, 0.3, 0.7] as const;
export const laneOf = (slot: number): Lane => MSLOT[((slot % MSLOT.length) + MSLOT.length) % MSLOT.length];

/** a ship this far (px) past an edge comes back in at the other one (the prototype: the sea goes round) */
export const WRAP_PX = 60;
/** dropped ships keep this close to the screen (px past an edge at most) */
export const DROP_EDGE_PX = 40;

/**
 * its speed (px/s): 10–22, a ship in an odd slot sails left; nearer ships (bigger) a little faster — the prototype's
 * makeSh: (10 + ((i·7) mod 4)·4) · (slot odd ? −1 : 1) · (0.6 + size·0.5)
 */
export function sailSpeed(i: number, slot: number): number {
  const S = laneOf(slot);
  return (10 + ((i * 7) % 4) * 4) * (slot % 2 ? -1 : 1) * (0.6 + S[1] * 0.5);
}

/** the sea a ship may be dropped on (the home's: below the horizon to the bottom; a continent's starts higher) */
export interface Sea {
  top: number;
  bottom: number;
  /** height → size (piecewise linear: far = small, near = big) */
  scale: readonly (readonly [number, number])[];
  /** the row borders by height */
  cuts: readonly [number, number];
}
/** the home's sea (the prototype's drop: lane .56–.9, size [[.6,.5],[.69,.78],[.83,1.08]], rows at .64 / .78) */
export const HOME_SEA: Sea = { top: 0.56, bottom: 0.9, scale: [[0.6, 0.5], [0.69, 0.78], [0.83, 1.08]], cuts: [0.64, 0.78] };
/** a continent's sea, seen from lower down (spawnStrangers: lane .42–.9, size from .5) */
export const LAND_SEA: Sea = { top: 0.42, bottom: 0.9, scale: [[0.5, 0.5], [0.69, 0.78], [0.83, 1.08]], cuts: [0.64, 0.78] };

/** 3-2 Mercury's hook (handoff 01 3-2 / M-R303): a ship stays on the sea only — dropped in the sky, it goes down to the water */
export const seaOnly =
  (sea: Sea = HOME_SEA): AllowedArea =>
  (x, y) => ({ x, y: clamp(y, sea.top, sea.bottom) });

export const rowOnSea = (y: number, sea: Sea = HOME_SEA): 0 | 1 | 2 => (y < sea.cuts[0] ? 0 : y < sea.cuts[1] ? 1 : 2);

/** one frame of a ship: sail on (round the edges), bob and tilt on the waves (the prototype's setupMer step) */
export function sailStep(b: { x: number; y: number; t: number; i: number; v: number; lane: number; rot: number; flip: boolean }, dt: number, W: number, H: number, pace = 1) {
  b.t += dt;
  b.x += b.v * dt * pace;
  if (b.x > W + WRAP_PX) b.x = -WRAP_PX;
  if (b.x < -WRAP_PX) b.x = W + WRAP_PX;
  b.y = b.lane * H + Math.sin(b.t * 1.6 + b.i) * 4;
  b.rot = Math.sin(b.t * 1.3 + b.i * 2) * 4;
  // client 2026-12-06: the angled boats are drawn bow to the lower left — one sailing right is mirrored
  b.flip = b.v > 0;
}

/** Mercury's layout (handoff 02 §1): seven ships on the lanes of MSLOT, sailing left and right; dragged, they stay on `sea` */
/**
 * client 2026-12-06 (a nearer boat was drawn under a farther one): the boats stack by depth — the lower a boat's
 * waterline (its bottom: the body + 8 + 60 × size px, harbourPlace) the nearer it is and the higher it is drawn, every
 * frame (drifting, sailing in / away, after a drag). The figures have their own stacking layer (.crowd).
 */
export const seaZ = (b: { y: number; size: number }): number => 10 + Math.max(0, Math.round(b.y + 8 + 60 * b.size));

export function sailMotion(sea: Sea = HOME_SEA, startX: (slot: number) => number = (slot) => MSLOT_X[((slot % 7) + 7) % 7]): FigureMotion {
  return {
    kind: 'sail',
    max: MERCURY_MAX,
    slotRow: (slot) => laneOf(slot)[2],
    slotSize: (slot) => laneOf(slot)[1],
    spawn(slot, n, W, H) {
      const L = laneOf(slot);
      const v = sailSpeed(n, slot);
      // the prototype's clock is the page's: a new ship starts mid-wave like the rest
      return makeBody({ x: startX(slot) * W, y: L[0] * H, lane: L[0], size: L[1], row: L[2], i: n, v, flip: v > 0, z: seaZ({ y: L[0] * H, size: L[1] }) });
    },
    step(b, dt, W, H, pace = 1) {
      sailStep(b, dt, W, H, pace);
      b.z = seaZ(b);
    },
    drop(b, W, H, allowed = seaOnly(sea)) {
      const p = allowed(b.x / W, b.y / H);
      b.lane = clamp(p.y, sea.top, sea.bottom);
      b.size = lerpPts(b.lane, sea.scale);
      b.row = rowOnSea(b.lane, sea);
      b.x = clamp(p.x * W, -DROP_EDGE_PX, W + DROP_EDGE_PX);
      b.y = b.lane * H;
    },
  };
}

/**
 * Client 2026-12-05 (水星のホーム): the home's mini boats are big enough to read on a phone and spread over the sea with
 * depth — eight places in three rows (front 2, middle 3, back 3; farther = smaller and higher; client 2026-12-05: always
 * eight on the home, a played one sails away and the next sails in — layout rotate), filled in an order that
 * looks spread out with only a few, chosen so that neighbours' boats never overlap (each boat's picture is ~85 % wide and
 * ~92 % tall of its square). The boats stay at their places and only drift a little (no wrapping round the edges, which
 * made them bunch at the sides). More people than places wait in the queue and come in when one is opened.
 * A spot: x (fraction of the width), the boat's bottom (fraction of the height), its size (× the figure slot).
 */
export type HarbourSpot = readonly [x: number, bottom: number, size: number, row: 0 | 1 | 2];
// client 2026-12-08 (ホームの設計): the beach chair's little pier low on the left, your lantern boat and your island far out
// on the sea at the sides — six boats, the near one right of the pier
export const HARBOUR_SPOTS: readonly HarbourSpot[] = [
  [0.5, 0.72, 0.85, 1],
  [0.66, 0.905, 1.25, 2],
  [0.4, 0.6, 0.6, 0],
  [0.64, 0.6, 0.6, 0],
  [0.18, 0.72, 0.85, 1],
  [0.82, 0.72, 0.85, 1],
];
export const HARBOUR_MAX = HARBOUR_SPOTS.length;
/**
 * client 2026-12-06: a phone turned sideways — the same eight places (same rows, same order), spread over the wide sea
 * so the boats can stay big: the back row between the front ones, the middle row out to the sides
 */
// client 2026-12-06 (fix): the back row stood behind the front and middle boats (only their masts showed) — now three
// clear bands: the back row high on the sea, the middle row in the gaps of the front row, the front row at the bottom
export const HARBOUR_SPOTS_WIDE: readonly HarbourSpot[] = [
  [0.5, 0.72, 0.85, 1],
  [0.3, 0.9, 1.25, 2],
  [0.7, 0.9, 1.25, 2],
  [0.3, 0.42, 0.6, 0],
  [0.5, 0.42, 0.6, 0],
  [0.7, 0.42, 0.6, 0],
];
const wide = (W: number, H: number) => W / H > 1.2;
/** client 2026-12-08 (ホームの設計): the repainted harbour — the beach chair's pier low on the left, the lantern boat at its
 * jetty and your island far out under the shore: the boats keep to the open sea (the same six places) */
export const HARBOUR_SPOTS_SET: readonly HarbourSpot[] = [
  [0.52, 0.72, 0.85, 1],
  [0.7, 0.905, 1.2, 2],
  [0.42, 0.56, 0.6, 0],
  [0.66, 0.56, 0.6, 0],
  [0.86, 0.71, 0.85, 1],
  [0.24, 0.53, 0.55, 0],
];
export const HARBOUR_SPOTS_WIDE_SET: readonly HarbourSpot[] = [
  [0.56, 0.72, 0.85, 1],
  [0.43, 0.92, 1.15, 2],
  [0.72, 0.92, 1.15, 2],
  [0.44, 0.48, 0.6, 0],
  [0.57, 0.45, 0.6, 0],
  [0.86, 0.72, 0.85, 1],
];
const spotsOf = (W: number, H: number) => (setsOn() ? (wide(W, H) ? HARBOUR_SPOTS_WIDE_SET : HARBOUR_SPOTS_SET) : wide(W, H) ? HARBOUR_SPOTS_WIDE : HARBOUR_SPOTS);
/** the home's figure slot (PlanetTemplateHome .fig: 104 × 120, its centre at the body, the mini HARBOUR_MINI_SCALE× its width at the bottom) */
const FIG_W = 104;
/** client 2026-12-06: the boats are detailed — bigger than other planets' residents (was 1.6), the front row big, the back row small */
export const HARBOUR_MINI_SCALE = 1.75;
const MINI_W = FIG_W * HARBOUR_MINI_SCALE;
/** the screen the spots were laid out for; other screens scale the boats (a landscape phone: smaller, never tiny) */
// client 2026-12-06 (H1): an iPad shows them big too (the cap was 1.25: on 1024×1366 they looked lost)
export const harbourScale = (W: number, H: number): number => (wide(W, H) ? clamp(Math.min(H / 460, W / 990), 0.5, H >= 1200 ? 2.75 : H >= 700 ? 2.4 : 1.9) : clamp(Math.min(W / 390, H / 844), 0.5, 1.75));
/** a spot's body (centre y in px) for its boat's bottom: the mini's bottom sits 68 px under the centre, scaled about y + 8 */
export function harbourPlace(slot: number, W: number, H: number): { x: number; y: number; size: number; row: 0 | 1 | 2 } {
  const all = spotsOf(W, H);
  const [x0, bottom0, size0, row] = all[((slot % HARBOUR_MAX) + HARBOUR_MAX) % HARBOUR_MAX];
  const { lift, squeeze } = harbourFit(all, W, H);
  const size = size0 * harbourScale(W, H);
  return { x: squeezeX(x0, squeeze) * W, y: bottom0 * H - lift - 8 - 60 * size, size, row };
}

/**
 * client 2026-12-07: the boats (and the name tag on their hull) kept clear of the {bati} button's corner
 * (viewport.ts batiBox) — all moved up together (never a back boat under the header), then the right part drawn in
 */
const SQUEEZE_FROM = 0.4;
const squeezeX = (x: number, q: number) => (x <= SQUEEZE_FROM ? x : SQUEEZE_FROM + (x - SQUEEZE_FROM) * q);
const fitCache = new Map<string, { lift: number; squeeze: number }>();
function harbourFit(all: readonly HarbourSpot[], W: number, H: number): { lift: number; squeeze: number } {
  const key = `${W}x${H}${setsOn() ? 's' : ''}`;
  const hit = fitCache.get(key);
  if (hit) return hit;
  const boxOf = ([x0, bottom, size0]: HarbourSpot, lift: number, q: number) => {
    const w = MINI_W * size0 * harbourScale(W, H);
    const cx = squeezeX(x0, q) * W;
    const b = bottom * H - lift;
    return { l: cx - w * 0.425 - HARBOUR_DRIFT_PX, r: cx + w * 0.425 + HARBOUR_DRIFT_PX, bottom: b + 6, top: b - w * 0.92 };
  };
  let need = 0;
  let room = Infinity;
  for (const s of all) {
    const b = boxOf(s, 0, 1);
    need = Math.max(need, liftForBati(b.l, b.r, b.bottom, W, H));
    room = Math.min(room, b.top - H * 0.125);
  }
  const lift = Math.max(0, Math.min(need, Math.floor(room)));
  let squeeze = 1;
  for (let i = 0; i < 80 && squeeze > 0.6; i++) {
    if (all.every((s) => { const b = boxOf(s, lift, squeeze); return liftForBati(b.l, b.r, b.bottom, W, H) === 0; })) break;
    squeeze -= 0.005;
  }
  const fit = { lift, squeeze };
  if (fitCache.size > 64) fitCache.clear();
  fitCache.set(key, fit);
  return fit;
}
/** a boat's visible box at a place (px), for the no-overlap test */
export function harbourBox(slot: number, W: number, H: number): { l: number; r: number; t: number; b: number } {
  const p = harbourPlace(slot, W, H);
  const w = MINI_W * p.size;
  const bottom = p.y + 8 + 60 * p.size;
  return { l: p.x - w * 0.425, r: p.x + w * 0.425, t: bottom - w * 0.92, b: bottom };
}
/** client 2026-12-06: an angled boat faces the middle of the sea — those on the left mirrored, the others as drawn */
export const harbourFlip = (cx: number): boolean => cx < 0.45;
/** how far (px) a boat drifts round its place */
export const HARBOUR_DRIFT_PX = 7;
export function harbourMotion(sea: Sea = HOME_SEA): FigureMotion {
  const base = sailMotion(sea);
  return {
    ...base,
    max: HARBOUR_MAX,
    slotRow: (slot) => HARBOUR_SPOTS[slot % HARBOUR_MAX][3],
    slotSize: (slot) => HARBOUR_SPOTS[slot % HARBOUR_MAX][2],
    spawn(slot, n, W, H) {
      const p = harbourPlace(slot, W, H);
      const b = makeBody({ x: p.x, y: p.y, cx: p.x / W, cy: p.y / H, lane: p.y / H, size: p.size, row: p.row, i: n, v: 0, flip: harbourFlip(p.x / W), z: seaZ(p) });
      HARBOUR_AT.set(b, { slot, s0: p.size / harbourScale(W, H), bf: (p.y + 8 + 60 * p.size) / H });
      return b;
    },
    step(b, dt, W, H, pace = 1) {
      if (b.drag) return;
      b.t += dt * pace;
      // the screen may change after the boats came (the first frame's size, a phone turned): size and place follow it
      const at = HARBOUR_AT.get(b);
      if (at?.slot != null) {
        // still at its place: the place of this screen (portrait or the wide layout)
        const p = harbourPlace(at.slot, W, H);
        b.size = p.size;
        b.cx = p.x / W;
        b.cy = p.y / H;
        b.row = p.row;
      } else if (at) {
        b.size = at.s0 * harbourScale(W, H);
        b.cy = (at.bf * H - 8 - 60 * b.size) / H;
      }
      b.x = b.cx * W + Math.sin(b.t * 0.35 + b.i * 1.7) * HARBOUR_DRIFT_PX;
      b.y = b.cy * H;
      b.rot = Math.sin(b.t * 0.9 + b.i * 2) * 1.2;
      b.flip = harbourFlip(b.cx);
      b.z = seaZ(b);
    },
    drop(b, W, H, allowed) {
      base.drop(b, W, H, allowed);
      b.size *= harbourScale(W, H) * 0.95;
      b.cx = b.x / W;
      b.cy = b.y / H;
      b.v = 0;
      b.flip = harbourFlip(b.cx);
      b.z = seaZ(b);
      HARBOUR_AT.set(b, { s0: b.size / harbourScale(W, H), bf: (b.y + 8 + 60 * b.size) / H });
    },
  };
}

/** a harbour boat's size before the screen's scale and its waterline (fraction of the height) */
const HARBOUR_AT = new WeakMap<object, { slot?: number; s0: number; bf: number }>();

// --- §2 a ship tapped: it comes to the front, the disc, the lyrics, the title --------------------------------------

/** after the tap: the song and the disc (ms) / the title and its reading (ms) */
export const SONG_START_MS = 450;
export const TITLE_MS = 2200;
/**
 * the title read in its maker's voice plays with the title's entrance (TITLE_MS), over the song as it is (the handoff asks
 * no ducking); a reading that arrives later than this after the entrance is left out (it would be read under another line)
 */
export const TITLE_VOICE_LATE_MS = 1500;
/** whether the title's reading may still play `sinceOpenMs` after the song was opened */
export const titleVoiceInTime = (sinceOpenMs: number, titleMs: number = TITLE_MS) => sinceOpenMs <= Math.max(0, titleMs) + TITLE_VOICE_LATE_MS;

/** where the picture disc, the lyrics and the title go (CSS top / width), by where the song is opened */
export const STAGE = {
  home: { disc: { top: '38%', width: '80%' }, lyrics: '60%', title: '6%' },
  play: { disc: { top: '37%', width: '78%' }, lyrics: '59%', title: '7%' },
  profile: { disc: { top: '30%', width: '62%' }, lyrics: '52%', title: '9%' },
  land: { disc: { top: '36%', width: '74%' }, lyrics: '63%', title: '7%' },
} as const;
export type StagePlace = keyof typeof STAGE;

/** the lyric being sung at `t` (s): which line, how much of it is coloured (0–100, from the left), the next line */
export function lyricAt(lines: readonly SongLyricLine[], t: number, duration?: number | null): { i: number; progress: number; next: string } {
  let i = -1;
  for (let j = 0; j < lines.length; j++) if (t >= lines[j].t) i = j;
  const next = lines.length ? lines[(i + 1) % lines.length].text : '';
  if (i < 0) return { i, progress: 0, next };
  const st = lines[i].t;
  const en = i + 1 < lines.length ? lines[i + 1].t : (duration ?? lines[i].end ?? st + 4);
  // the colour fills over the first 80% of the line's time (the prototype's lyricsStart)
  const progress = clamp(((t - st) / Math.max(0.001, (en - st) * 0.8)) * 100, 0, 100);
  return { i, progress, next };
}

// --- the title: each song its own font and entrance (M-R283 / M-R284) ----------------------------------------------

export type TitleMotion = 'pop' | 'float' | 'slam' | 'glitch' | 'brush';
export interface TitleStyle {
  font: string;
  /** the Google Fonts family (loaded for the title's own letters only) */
  family: string;
  motion: TitleMotion;
}
const T = (font: string, motion: TitleMotion, family = font.replace(/ /g, '+')): TitleStyle => ({ font, family, motion });
/** the prototype's pairs (TSTYLE), by title */
const BY_TITLE: Record<string, TitleStyle> = {
  夏のはじまり: T('Mochiy Pop One', 'pop'),
  チルな午後: T('Zen Kurenaido', 'float'),
  パーティー: T('Rampart One', 'glitch'),
  夜のバラード: T('Shippori Mincho B1', 'float', 'Shippori+Mincho+B1:wght@800'),
  走れ: T('Reggae One', 'slam'),
};
/** until the title's own pair is chosen when the song is made (M-R284: by AI, later): by the song's genre */
const BY_GENRE: Record<string, TitleStyle> = {
  'J-POP': T('Mochiy Pop One', 'pop'),
  アニソン: T('Hachi Maru Pop', 'pop'),
  ローファイ: T('Zen Kurenaido', 'float'),
  バラード: T('Shippori Mincho B1', 'float', 'Shippori+Mincho+B1:wght@800'),
  ジャズ: T('Shippori Mincho B1', 'float', 'Shippori+Mincho+B1:wght@800'),
  EDM: T('Rampart One', 'glitch'),
  ロック: T('Reggae One', 'slam'),
  ヒップホップ: T('Dela Gothic One', 'slam'),
  シティポップ: T('Kaisei Decol', 'brush', 'Kaisei+Decol:wght@700'),
};
const ANY: TitleStyle[] = [BY_GENRE['J-POP'], BY_GENRE['ローファイ'], BY_GENRE.EDM, BY_GENRE['バラード'], BY_GENRE['ロック']];

export function titleStyle(title: string, tags?: WorkTags | null): TitleStyle {
  if (BY_TITLE[title]) return BY_TITLE[title];
  if (tags?.main && BY_GENRE[tags.main]) return BY_GENRE[tags.main];
  let h = 0;
  for (const ch of title) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return ANY[h % ANY.length];
}

/** a letter's kind sets its size in the title (M-R284: kanji ×1.14, katakana ×1, hiragana ×0.8, the rest ×0.92) */
export const letterKind = (ch: string): 'kj' | 'hr' | 'kt' | 'lt' => (/[一-鿿々]/.test(ch) ? 'kj' : /[぀-ゟ]/.test(ch) ? 'hr' : /[゠-ヿー]/.test(ch) ? 'kt' : 'lt');
/** the gap between letters coming in (s), by the entrance */
export const LETTER_GAP: Record<TitleMotion, number> = { pop: 0.045, float: 0.09, slam: 0.07, glitch: 0.03, brush: 0 };

// --- §3 ▶ the view from your pier ----------------------------------------------------------------------------------

/** your house on the backdrop (MHOUSE): you dance out of it when ▶ is pressed */
export const MHOUSE = { x: 0.77, y: 0.53 } as const;
/** a ship in the play view: comes from the left, stops in front, the song (to its end), then leaves to the right (playM) */
export const PIER_PATH = {
  from: { x: -0.15, y: 0.6, size: 0.35 },
  sit: { x: 0.42, y: 0.67, size: 1.25 },
  front: { x: 0.5, y: 0.84, size: 1.9 },
  away: { x: 1.2, y: 0.62, size: 0.5 },
  arriveMs: 1800,
  leaveMs: 1400,
  /** the title after the ship stops (ms) */
  titleMs: 1500,
} as const;
export const ALL_HEARD = '♪ 今日の曲、全部聴いたね！';

// --- the sample (the preview's demo cast: the prototype's songs) ---------------------------------------------------

/** the prototype's five songs (MSONG) — full songs, about 60–75 s each (M-R291) */
export const SAMPLE_SONGS = ['夏のはじまり', 'チルな午後', 'パーティー', '夜のバラード', '走れ'] as const;
export const sampleSongUrl = (k: number) => `/planets/sample/song-${k}.mp3`;
/** the prototype's lyrics with their times (LYRICS: songs 1 and 3; the others play without lyrics) */
export const SAMPLE_LYRICS: Record<number, SongLyricLine[]> = {
  1: [
    { t: 0.6, text: '青い空に 手をのばして' },
    { t: 4.4, text: '波の音が 背中を押す' },
    { t: 8.2, text: 'はじまるよ ぼくらの夏', chorus: true },
    { t: 12.0, text: 'いま 走り出せ', chorus: true },
  ],
  3: [
    { t: 0.5, text: '光るフロアに 飛びこんで' },
    { t: 4.2, text: 'みんなで 手を上げろ' },
    { t: 8.0, text: '夜が明けるまで 踊ろう' },
    { t: 12.0, text: 'パーティー パーティー' },
  ],
};
/** which sample song a url is (/planets/sample/song-K.mp3) */
export const sampleSongOf = (url: string | null | undefined): number | null => {
  const m = /\/planets\/sample\/song-(\d)\.mp3$/.exec(url ?? '');
  return m ? Number(m[1]) : null;
};
/** a stand-in ship for someone with no figure painted yet (the prototype's four coloured ships) */
export const shipStandIn = (seed: string) => {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return `/planets/ships/ship-${(h % 4) + 1}.webp`;
};

/**
 * Story chat 2026-11-25: while the title is read in its maker's voice the song dips a little — down to 60% over 0.2 s,
 * back to full over 0.4 s once the reading ends — so the maker's voice is heard clearly.
 */
export const DUCK = { level: 0.6, downMs: 200, upMs: 400 } as const;
/** the volume `t` ms into a ramp from `from` to `to` lasting `ms` (linear, clamped) */
export function rampAt(from: number, to: number, ms: number, t: number): number {
  if (ms <= 0 || t >= ms) return to;
  if (t <= 0) return from;
  return from + (to - from) * (t / ms);
}
