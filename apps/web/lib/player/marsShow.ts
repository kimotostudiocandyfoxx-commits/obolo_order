/**
 * Mars's ショー (client 2026-12-07): two ways to enjoy everyone's films in the near-future Mars city, built only from what
 * each member already has (their rider on the light disc, their member colour, their films) and shared art (the neon
 * canyon, towers, billboards, traffic discs, the drive-in deck and its sky screen — public/planets/mars-show).
 * The films are heavy, so both only play digests (lib/player/marsDigest); a tap opens the whole film in the theater.
 *
 *  - UFOチェイス (play): you pilot your own disc down a neon megacity canyon (up / down / left / right): towers on both
 *    sides, sky bridges and holo arches overhead, disc traffic; giant billboards play the digests, and flying through
 *    one brings the anime cut-in, its digest big and its title.
 *  - 空のドライブインシアター (watch): a giant screen floating in the night sky over a deck of parked discs (everyone's
 *    riders), the digests one after another on the beat, a marquee title and the maker's cut-in.
 *
 * Everything here is pure (tested in marsShow.test.ts); the screen is components/player/MarsShow.tsx.
 */
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';

export type MarsShowMode = 'chase' | 'drive';

export const MARS_SHOW_MODES: readonly { id: MarsShowMode; label: string; sub: string; blurb: string }[] = [
  // audit 2026-12-07: every planet's picker reads the same — 見て楽しむ first (and chosen), then 動かして遊ぶ
  { id: 'drive', label: '空のドライブインシアター', sub: '見て楽しむ', blurb: '夜空に浮かぶ大スクリーン。みんなの映像の見どころが、ビートに乗って次々に' },
  { id: 'chase', label: 'UFOチェイス', sub: '動かして遊ぶ', blurb: 'じぶんの円盤でネオンの摩天楼を飛ぼう。看板をくぐると、その映像が大きく流れる' },
];

export const MARS_SHOW_DIR = '/planets/mars-show';
const P = (n: string) => `${MARS_SHOW_DIR}/${n}.webp`;
export const MARS_SHOW_PIC = {
  sky: P('sky-a'),
  skyWide: P('sky-b'),
  skylineFar: P('skyline-far'),
  skylineMid: P('skyline-mid'),
  towers: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((k) => P(`tower-${k}`)),
  arch: P('arch-holo'),
  ring: P('arch-ring'),
  bridge: P('bridge'),
  boards: ['a', 'b', 'c'].map((k) => P(`board-${k}`)),
  discs: ['a', 'b', 'c', 'd'].map((k) => P(`disc-${k}`)),
  /** quality pass 2026-12-08 (proposal #1): the home's own crimson UFO from behind, its cockpit open — you fly IN it */
  ufoBack: P('ufo-back'),
  drive: P('drivein'),
  driveWide: P('drivein-wide'),
  /** the drive-in's floating screen: a gold retro-future marquee screen on hover pylons (its own design, not a billboard) */
  screen: P('sky-screen'),
  /** the two modes' cards on the picker */
  cardChase: P('card-chase'),
  cardDrive: P('card-drive'),
  deckFront: P('deck-front'),
  beams: P('beams'),
  haze: P('neon-haze'),
} as const;

/**
 * where each frame's screen is (fractions of the picture: left, top, width, height) — measured from the magenta screen
 * area when the pictures were made (scripts/show-modes/mars-show-export.py writes mars-show/screens.json; these are its
 * numbers)
 */
export type ScreenBox = readonly [number, number, number, number];

/**
 * where each frame picture's screen is (left, top, width, height as fractions of the picture), measured from the
 * magenta screen area when the pictures were exported (scripts/show-modes/mars-show-export.py → mars-show/screens.json)
 */
export const MARS_SCREENS: Readonly<Record<string, ScreenBox>> = {
  'board-a': [0.0742, 0.2199, 0.8522, 0.4861],
  'board-b': [0.0755, 0.1759, 0.849, 0.537],
  'board-c': [0.123, 0.2305, 0.7539, 0.4893],
  'screen-frame': [0.0977, 0.2303, 0.8047, 0.4688],
  'sky-screen': [0.138, 0.2627, 0.724, 0.4595],
};

/** a film that can be shown (a video or a song with a picture — not a picture post) */
export const isFilmWork = (w: Pick<HomeWork, 'url'>) => !!w.url && !/\.(webp|png|jpe?g|gif)(\?|$)/i.test(w.url);

export interface ShowFilm {
  person: HomePerson;
  work: HomeWork;
}

/** each person's films (newest first, up to `per` each), interleaved person by person in the home's order, at most `max` */
export function showFilms(people: readonly HomePerson[], per = 2, max = 24): ShowFilm[] {
  const lists: ShowFilm[][] = [];
  const seen = new Set<string>();
  for (const p of people) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const ws = p.works.filter(isFilmWork).slice(0, per);
    if (ws.length) lists.push(ws.map((work) => ({ person: p, work })));
  }
  const out: ShowFilm[] = [];
  for (let r = 0; r < per; r++) for (const l of lists) if (l[r] && out.length < max) out.push(l[r]);
  return out;
}

/** the next / previous index (wraps) */
export const stepOf = (i: number, d: number, n: number) => (n <= 0 ? 0 : (((i + d) % n) + n) % n);

/** a stable 0..1 from an integer (the canyon's towers, the traffic) */
export function hash01(i: number): number {
  let x = (i | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// ── UFOチェイス ────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The canyon's world: x across (−1 left … +1 right of where you may fly), y up (−1 low … +1 high), z ahead. Towers stand
 * beyond |x| = 1; the camera rides a little behind and above your disc.
 */
export const CHASE = {
  /** cruising speed (world units a second) and the boost when holding forward */
  speed: 9,
  /** how far ahead things are drawn */
  far: 60,
  /** one tower every this much z on each side */
  towerGap: 3.2,
  /** a billboard every this much z */
  boardGap: 26,
  /** an arch or bridge every this much z */
  spanGap: 17,
  /** the camera sits this far behind the disc */
  camBack: 2.4,
  /** the focal length as a share of the screen's shorter side */
  focal: 0.9,
  /** steering: acceleration, damping (1/s), max speed across */
  accel: 7,
  damp: 3.2,
  maxV: 2.6,
} as const;

export interface Flyer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
}

/** a step of your disc: steer (−1..1 on both axes) accelerates, damping slows, the canyon's walls hold you (a soft bounce) */
export function stepFlyer(f: Flyer, ax: number, ay: number, dt: number, speed: number = CHASE.speed): Flyer {
  const cl = (v: number) => Math.max(-1, Math.min(1, v));
  let vx = f.vx + cl(ax) * CHASE.accel * dt;
  let vy = f.vy + cl(ay) * CHASE.accel * dt;
  const k = Math.exp(-CHASE.damp * dt);
  vx *= k;
  vy *= k;
  const m = Math.hypot(vx, vy);
  if (m > CHASE.maxV) {
    vx = (vx / m) * CHASE.maxV;
    vy = (vy / m) * CHASE.maxV;
  }
  let x = f.x + vx * dt;
  let y = f.y + vy * dt;
  if (x < -1 || x > 1) {
    x = cl(x);
    vx = -vx * 0.35;
  }
  if (y < -1 || y > 1) {
    y = cl(y);
    vy = -vy * 0.35;
  }
  return { x, y, vx, vy, z: f.z + speed * dt };
}

/** drag steering: the finger's offset from the disc on the screen, as −1..1 per axis (`reach`: full at this distance) */
export function dragAxes(dx: number, dy: number, reach: number): { x: number; y: number } {
  const r = Math.max(1, reach);
  const cl = (v: number) => Math.max(-1, Math.min(1, v));
  const x = cl(dx / r);
  const y = cl(-dy / r);
  return { x: Math.abs(x) < 0.06 ? 0 : x, y: Math.abs(y) < 0.06 ? 0 : y };
}

/** how wide one world unit across is drawn (×s): 1.15 on a wide screen, down to 0.8 upright */
export const xScale = (W: number, H: number) => 0.8 + 0.35 * Math.max(0, Math.min(1, (W / H - 0.5) / 0.8));

/** world → screen: the point (x, y) at depth dz ahead of the camera; null behind it. `s` is the scale there */
export function project(x: number, y: number, dz: number, cam: { x: number; y: number }, W: number, H: number): { sx: number; sy: number; s: number } | null {
  if (dz <= 0.05) return null;
  const f = Math.min(W, H) * CHASE.focal;
  const s = f / dz;
  // the canyon is a little wider than it is high on the screen; on an upright screen it is drawn narrower, so its walls
  // stay in view
  return { sx: W / 2 + (x - cam.x) * s * xScale(W, H), sy: H * 0.46 - (y - cam.y) * s * 0.75, s };
}

/** how many tower pictures there are */
export const TOWER_KINDS = MARS_SHOW_PIC.towers.length;

export interface TowerSlot {
  side: -1 | 1;
  z: number;
  /** which tower picture */
  pic: number;
  /** how far beyond the wall it stands (world x beyond 1) */
  out: number;
  /** its height (world units above y = −1.6) */
  h: number;
  /** mirrored */
  flip: boolean;
}

/** the towers in [z0, z1) on both sides, stable for each slot (the same tower every time you pass that z) */
export function towersIn(z0: number, z1: number): TowerSlot[] {
  const out: TowerSlot[] = [];
  const g = CHASE.towerGap;
  for (let i = Math.floor(z0 / g); i * g < z1; i++) {
    for (const side of [-1, 1] as const) {
      const r = hash01(i * 2 + (side > 0 ? 1 : 0));
      const z = i * g + (side > 0 ? g / 2 : 0) + r * 0.6;
      if (z < z0 || z >= z1) continue;
      out.push({ side, z, pic: Math.floor(r * TOWER_KINDS) % TOWER_KINDS, out: 0.45 + hash01(i * 7 + side) * 0.9, h: 4.2 + hash01(i * 13 + side * 3) * 3.4, flip: side < 0 });
    }
  }
  return out;
}

export interface SpanSlot {
  z: number;
  kind: 'arch' | 'ring' | 'bridge';
  /** a bridge's height (world y) */
  y: number;
}

/** the arches and sky bridges in [z0, z1) — never at a billboard's z */
export function spansIn(z0: number, z1: number): SpanSlot[] {
  const out: SpanSlot[] = [];
  const g = CHASE.spanGap;
  for (let i = Math.max(1, Math.floor(z0 / g)); i * g < z1; i++) {
    const z = i * g;
    if (z < z0) continue;
    const bz = z / CHASE.boardGap;
    if (Math.abs(bz - Math.round(bz)) * CHASE.boardGap < 4) continue;
    const r = hash01(i * 31 + 5);
    out.push({ z, kind: r < 0.36 ? 'arch' : r < 0.6 ? 'ring' : 'bridge', y: 1.05 + r * 0.6 });
  }
  return out;
}

export interface BoardSlot {
  /** the billboard's number (z = n × boardGap) */
  n: number;
  z: number;
  /** its middle (world) — inside the canyon, so you can fly through it */
  x: number;
  y: number;
  /** which film (index into the films) */
  film: number;
  /** which frame picture */
  frame: number;
}

/** the screen's half size (world): a billboard is 16:9, BOARD_W wide */
export const BOARD_W = 1.15;
export const BOARD_H = BOARD_W * (9 / 16);

/** the billboards in [z0, z1): one every boardGap, its place across stable, the films in turn */
export function boardsIn(z0: number, z1: number, films: number): BoardSlot[] {
  if (films <= 0) return [];
  const out: BoardSlot[] = [];
  const g = CHASE.boardGap;
  for (let n = Math.max(1, Math.ceil(z0 / g)); n * g < z1; n++) {
    const r = hash01(n * 17 + 3);
    const q = hash01(n * 23 + 11);
    out.push({ n, z: n * g, x: (r - 0.5) * 1.1, y: (q - 0.5) * 0.9, film: (n - 1) % films, frame: n % 3 });
  }
  return out;
}

/**
 * did the disc pass through this billboard's screen (its centre within the screen as it crossed the board's z)? `scale`:
 * the board is drawn that much bigger (the film look's hero sign), and so is what counts
 */
export function throughBoard(prevZ: number, f: Flyer, b: BoardSlot, scale = 1): boolean {
  if (!(prevZ < b.z && f.z >= b.z)) return false;
  return Math.abs(f.x - b.x) <= BOARD_W * 0.62 * scale && Math.abs(f.y - b.y) <= BOARD_H * 0.75 * scale;
}

/** the billboard coming up (the nearest ahead within `reach`), else null */
export function boardAhead(z: number, films: number, reach: number = CHASE.far): BoardSlot | null {
  return boardsIn(z, z + reach, films)[0] ?? null;
}

export interface Traffic {
  /** lane across and height */
  x: number;
  y: number;
  /** where it was at t = 0, its own speed (slower than you: you overtake them) */
  z0: number;
  v: number;
  pic: number;
}

/** the traffic discs: `n` lanes, each disc flying ahead at its own speed (you overtake them) */
export function trafficOf(n: number): Traffic[] {
  return Array.from({ length: n }, (_, i) => ({
    x: (hash01(i * 5 + 1) - 0.5) * 2.4,
    y: (hash01(i * 9 + 2) - 0.5) * 1.8 + 0.3,
    z0: 6 + i * 7.5,
    v: 3 + hash01(i * 3 + 7) * 3.5,
    pic: i % MARS_SHOW_PIC.discs.length,
  }));
}

/** a traffic disc's z at time t (it wraps ahead of you again once you have passed it) */
export function trafficZ(c: Traffic, t: number, myZ: number): number {
  const span = CHASE.far * 1.1;
  const z = c.z0 + c.v * t;
  const rel = z - myZ + 2;
  return myZ - 2 + (((rel % span) + span) % span);
}

// ── 空のドライブインシアター ───────────────────────────────────────────────────────────────────────────────────────

/** each digest's turn on the screen: a whole number of bars of the beat, close to DIGEST_S */
export function barsFor(bpm: number, seconds = 7): number {
  const bar = (60 / Math.max(40, bpm)) * 4;
  return Math.max(2, Math.round(seconds / bar));
}

/** the next bar line after `t` (seconds on the beat's clock that started at t0) */
export function nextBar(t: number, t0: number, bpm: number): number {
  const bar = (60 / Math.max(40, bpm)) * 4;
  if (t <= t0) return t0;
  return t0 + Math.ceil((t - t0) / bar - 1e-6) * bar;
}

export interface ParkedDisc {
  id: string;
  /** on the deck: x across (0..1 of the screen), y down (0..1, further = smaller), its size (share of the screen's width) */
  x: number;
  y: number;
  size: number;
  /** the one that is yours: front and centre */
  mine: boolean;
}

/**
 * the parked discs on the deck in rows (like cars at a drive-in): yours front and centre, the rest in rows behind it,
 * further rows smaller and closer together, at most `max`
 */
export function parkLot(ids: readonly string[], ownId: string | null, max = 14): ParkedDisc[] {
  const others = ids.filter((id) => id !== ownId).slice(0, max - (ownId ? 1 : 0));
  const out: ParkedDisc[] = [];
  if (ownId) out.push({ id: ownId, x: 0.5, y: 1, size: 0.3, mine: true });
  const rows = [ownId ? 4 : 5, 6, 7];
  let k = 0;
  for (let r = 0; r < rows.length && k < others.length; r++) {
    const n = rows[r];
    const y = 0.78 - r * 0.2;
    const size = 0.2 - r * 0.045;
    for (let j = 0; j < n && k < others.length; j++, k++) {
      // the front row leaves the middle free for yours
      let x = (j + 0.5) / n;
      if (r === 0 && ownId) x = j < n / 2 ? 0.08 + j * 0.14 : 0.92 - (n - 1 - j) * 0.14;
      out.push({ id: others[k], x, y, size, mine: false });
    }
  }
  return out;
}

/** the spots around the featured rider (client 2026-12-08: few riders, strong perspective): two near, two far */
export const STAGE_SPOTS: readonly { x: number; y: number; size: number }[] = [
  { x: 0.17, y: 0.74, size: 0.25 },
  { x: 0.83, y: 0.74, size: 0.25 },
  { x: 0.33, y: 0.47, size: 0.16 },
  { x: 0.67, y: 0.47, size: 0.16 },
];

/**
 * the drive-in's riders (client 2026-12-08, R59 on iPad: 「今の人が真ん中の前、ドカンと1人。人数は少なく」): the maker
 * whose film is on stands front and centre, big; at most four others around and behind them, smaller and further back —
 * the makers coming next first, then yours, then the one just before. `order` is the makers in film order.
 */
export function stageLot(order: readonly string[], featuredId: string, ownId: string | null, max = 5): ParkedDisc[] {
  const ids = [...new Set(order)];
  const i = Math.max(0, ids.indexOf(featuredId));
  const want: string[] = [];
  const add = (id: string | null | undefined) => {
    if (id && id !== featuredId && !want.includes(id) && ids.includes(id)) want.push(id);
  };
  add(ids[(i + 1) % ids.length]);
  add(ownId);
  add(ids[(i + 2) % ids.length]);
  add(ids[(i - 1 + ids.length) % ids.length]);
  for (let k = 3; want.length < max - 1 && k < ids.length; k++) add(ids[(i + k) % ids.length]);
  const out: ParkedDisc[] = [{ id: featuredId, x: 0.5, y: 1, size: 0.44, mine: featuredId === ownId }];
  want.slice(0, Math.min(max - 1, STAGE_SPOTS.length)).forEach((id, k) => out.push({ id, ...STAGE_SPOTS[k], mine: id === ownId }));
  return out;
}
