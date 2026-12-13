import { cosmosAfterHere } from '@/lib/cosmosAfter';
/**
 * 火星の「映画みたい」ためし (client 2026-12-12): the drive-in show and the UFO chase drawn as one painted key-art
 * scene each — a slow camera push, a cinemagraph loop, light passes, film cuts in and out, quiet glass-and-gold
 * controls — instead of many small cut-outs. Every function and data flow of the show stays as it is; only how it is
 * drawn changes. Behind a switch so the client can compare: off in production unless the build turns it on
 * (NEXT_PUBLIC_MARS_FILM=on), a tester's own toggle (this browser), or ?marsfilm=1 / ?marsfilm=0 for a link.
 */
export const MARS_FILM_KEY = 'obolo.marsFilm';
export const MARS_FILM_DIR = '/planets/mars-film';

export const MARS_FILM_PIC = {
  drive: `${MARS_FILM_DIR}/drive-key.webp`,
  driveWide: `${MARS_FILM_DIR}/drive-wide.webp`,
} as const;

/** the cinemagraph loops (sky, neon, haze move; the rest holds still), the same frame as the key art */
export const MARS_FILM_LOOP = {
  drive: `${MARS_FILM_DIR}/drive-loop.mp4`,
  driveMask: `${MARS_FILM_DIR}/drive-loop-mask.png`,
  driveWide: null as string | null,
} as const;

/** [left, top, width, height] of the painted screen in each key art, as fractions of the picture */
export type FilmBox = readonly [number, number, number, number];
export const MARS_FILM_SCREEN: { drive: FilmBox; driveWide: FilmBox } = {
  drive: [0.2246, 0.1608, 0.543, 0.209],
  driveWide: [0.3079, 0.1006, 0.3835, 0.2646],
};
/**
 * Where the riders stand in each key art: [x, feet y, height] as fractions of the picture — the maker whose film is on
 * first (front and centre), then two on the painted hover seats left and right
 */
export const MARS_FILM_SPOTS: { drive: readonly (readonly [number, number, number])[]; driveWide: readonly (readonly [number, number, number])[] } = {
  drive: [
    [0.5, 0.875, 0.3],
    [0.19, 0.705, 0.17],
    [0.775, 0.72, 0.17],
  ],
  driveWide: [
    [0.5, 0.73, 0.33],
    [0.256, 0.725, 0.27],
    [0.742, 0.725, 0.27],
  ],
};
/** the key arts' own sizes (the screen box is placed on the picture as `object-fit: cover` shows it) */
export const MARS_FILM_SIZE = { drive: [1024, 1536], driveWide: [1536, 1024], chase: [1024, 1536], chaseWide: [1536, 1024] } as const;

/** on or off: the link (?marsfilm=1/0, kept for this browser), then this browser's toggle, then the build's default */
export function marsFilmOn(search?: string, stored?: string | null, env?: string, cosmosAfter = false): boolean {
  const q = search ? new URLSearchParams(search).get('marsfilm') : null;
  if (q === '1' || q === 'on') return true;
  if (q === '0' || q === 'off') return false;
  if (stored === '1') return true;
  if (stored === '0') return false;
  // 〔コスモス後〕 (client 2026-12-13): every finished part on — the film mode too, unless this browser switched it off
  if (cosmosAfter) return true;
  return env === 'on' || env === '1';
}

export function isMarsFilm(): boolean {
  if (typeof window === 'undefined') return false;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(MARS_FILM_KEY);
    const q = new URLSearchParams(window.location.search).get('marsfilm');
    if (q === '1' || q === '0') localStorage.setItem(MARS_FILM_KEY, q);
  } catch {
    // blocked storage: the link and the build decide
  }
  return marsFilmOn(window.location.search, stored, process.env.NEXT_PUBLIC_MARS_FILM, cosmosAfterHere());
}

export function setMarsFilm(on: boolean): void {
  try {
    localStorage.setItem(MARS_FILM_KEY, on ? '1' : '0');
  } catch {
    // private window: nothing kept
  }
}

/**
 * Where a box on a picture shown with `object-fit: cover` (centred at `pos`) lands in a W×H view, in px.
 * The screen's video sits exactly on the painted screen at any phone or iPad size.
 */
export function coverBox(box: FilmBox, img: readonly [number, number], W: number, H: number, pos: readonly [number, number] = [0.5, 0.5], zoom = 1): { l: number; t: number; w: number; h: number } {
  const k = Math.max(W / img[0], H / img[1]) * zoom;
  const iw = img[0] * k;
  const ih = img[1] * k;
  const ox = (W - iw) * pos[0];
  const oy = (H - ih) * pos[1];
  return { l: ox + box[0] * iw, t: oy + box[1] * ih, w: box[2] * iw, h: box[3] * ih };
}

/**
 * 火星のUFOチェイス、高画質ループ動画で (client 2026-12-12, after the key-art try): the chase's whole world is a fast
 * painted fly-through LOOP per height — no cut-out towers or arches sliding at you. ↑ / ↓ change the height: a clip
 * climbing (or, played reversed, diving) from one height's painting to the next, which ends exactly on the next loop's
 * first frame. The posters of the members' films, the discs and your rider stay on top as before.
 */
export interface MarsLoopLevel {
  id: 'low' | 'mid' | 'high';
  /** the height's name on its button and its title card */
  ja: string;
  loop: string;
  poster: string;
}
export const MARS_LOOP_LEVELS: readonly MarsLoopLevel[] = (['low', 'mid', 'high'] as const).map((id) => ({
  id,
  ja: { low: '峡谷', mid: '台地の上', high: '雲の上' }[id],
  loop: `${MARS_FILM_DIR}/loop-${id}.mp4`,
  poster: `${MARS_FILM_DIR}/loop-${id}.webp`,
}));
/** the clip between height i and i+1: up climbs (its last frame is the next height's first), down is it reversed */
export function marsLoopMove(from: number, to: number): { src: string; next: number } | null {
  if (to === from || to < 0 || to >= MARS_LOOP_LEVELS.length) return null;
  const next = from + Math.sign(to - from);
  const a = MARS_LOOP_LEVELS[Math.min(from, next)].id;
  const b = MARS_LOOP_LEVELS[Math.max(from, next)].id;
  return { src: `${MARS_FILM_DIR}/move-${a}-${b}${next > from ? '' : '-down'}.mp4`, next };
}
/** the loops run a little faster than painted (speed), the moves faster still (a quick climb) */
export const MARS_LOOP_RATE = 1.15;
export const MARS_MOVE_RATE = 1.6;

/**
 * 火星の映画モード、アイコンをなじませる (client 2026-12-12: 「出てくるアイコンがちょっと安く見えちゃう」): what flies over
 * the loops is lit as if it were IN them. Each height has its own light: the sun is low ahead in all three (back light),
 * so the things coming at you are a little shaded in that height's colour, with a bright rim on their upper edges and a
 * glow in its colour. `shade` multiplies the picture by `shadeK`; `rim` and `glow` are added light; `streak` the speed
 * lines' colour (r,g,b).
 */
export interface LoopGrade {
  shade: string;
  shadeK: number;
  rim: string;
  glow: string;
  streak: string;
}
export const MARS_LOOP_GRADE: Record<MarsLoopLevel['id'], LoopGrade> = {
  // the canyon: warm dusk, the walls' shadow orange-brown
  low: { shade: '#a8562e', shadeK: 0.34, rim: '#ffcf8f', glow: '#ff9a52', streak: '255,200,140' },
  // over the mesas: the sun's own light, nearly neutral
  mid: { shade: '#8c6a58', shadeK: 0.18, rim: '#fff0d6', glow: '#ffc98e', streak: '255,234,204' },
  // above the clouds: cool blue-white shade under a warm-white rim
  high: { shade: '#4a5f9c', shadeK: 0.3, rim: '#eef5ff', glow: '#a9c8ff', streak: '214,232,255' },
};

/** how many traffic discs fly in the film look (fewer, so each one reads; the old look keeps its seven) */
export const FILM_TRAFFIC = 3;
/**
 * the hero billboard is this much bigger than a billboard of the old look — drawn AND hit (throughBoard's `scale`), so
 * the one sign on screen reads from afar and flying through what you see counts
 */
export const HERO_SCALE = 2;

/**
 * The hero fly-by's pace (the film look): the chase eases to ~60 % speed while the billboard ahead is close (from 11 to
 * 3 units away, where you can tap it), then back to full once it is passed. `dz` = the billboard's z − yours; null = none.
 */
export function heroPace(dz: number | null): number {
  if (dz == null || dz <= 0 || dz >= 11) return 1;
  if (dz <= 3) return 0.6 + 0.4 * (1 - dz / 3) * 0.5;
  const k = (11 - dz) / 8;
  const s = k * k * (3 - 2 * k);
  return 1 - 0.4 * s;
}

/**
 * Depth of field (the film look): far things are drawn soft and a little smaller, near ones sharp. Returns the share of
 * the soft copy (0 sharp … 1 soft) and the size factor, by the distance ahead.
 */
export function depthOf(dz: number): { soft: number; size: number } {
  const soft = Math.max(0, Math.min(1, (dz - 12) / 18));
  return { soft, size: 1 - soft * 0.12 };
}


// ── 3D traffic (client 2026-12-13: 「その方向で一回火星の映画モードに UFO を入れてほしい」) ─────────────────────────────
/**
 * The film look's traffic UFOs are the 3D model (components/player/ufo3dSprite), lit per height in the cel look; your
 * own UFO stays the painted picture (it is the biggest thing on screen, seen from behind, and the painting reads better
 * close up). Off with reduced motion, when WebGL fails, or with ?ufo3d=0 (the pictures as before).
 */
export const MARS_UFO3D = { traffic: `${MARS_FILM_DIR}/ufo3d/traffic-ufo.glb` } as const;

/** each traffic lane's colour (a tint over the painted hull): the first as painted, then cyan, then gold */
export const UFO3D_TINTS: readonly (string | null)[] = [null, '#6fd6ff', '#ffc46b'];

/**
 * the share of the 3D picture's width the UFO takes vs the flat picture's (the model fills 80 % of its canvas, the
 * painted disc ~68 % of its picture), so a 3D UFO stands exactly as big as the picture it replaces
 */
export const UFO3D_FIT = 0.68 / 0.8;

export function ufo3dOn(search?: string): boolean {
  return !/[?&]ufo3d=0(&|$)/.test(search ?? '');
}

const hex = (c: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (v: number[]) => `#${v.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')}`;
const mixHex = (a: string, b: string, k: number) => toHex(hex(a).map((x, i) => x + (hex(b)[i] - x) * k));

/** two heights' light blended (a climb or a dive eases the light over ~0.7 s) */
export function mixGrade(a: LoopGrade, b: LoopGrade, k: number): LoopGrade {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return { shade: mixHex(a.shade, b.shade, k), shadeK: a.shadeK + (b.shadeK - a.shadeK) * k, rim: mixHex(a.rim, b.rim, k), glow: mixHex(a.glow, b.glow, k), streak: k < 0.5 ? a.streak : b.streak };
}

/**
 * A traffic UFO's turn as it flies (radians): it shows its side as it passes off-centre (`rx`: its screen x from the
 * vanishing point, −0.5…0.5 of the width), you look down on it more the lower it is (`ry`: screen y below the horizon,
 * share of the height), and it banks into its own weave (`phase` = the weave's angle, the same sine that moves it).
 */
export function trafficTurn(rx: number, ry: number, phase: number): { yaw: number; pitch: number; bank: number } {
  const weave = Math.cos(phase);
  return {
    yaw: -0.35 + rx * 1.7 + weave * 0.18,
    pitch: Math.max(0.04, Math.min(0.62, 0.2 + ry * 0.9)),
    bank: -weave * 0.32 - rx * 0.25,
  };
}
