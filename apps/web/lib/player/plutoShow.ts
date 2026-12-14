/**
 * Pluto's ショー (client 2026-12-07): two ways to meet everyone's books on a snowy night, built only from what each member
 * already has (their Pluto figure, their member colour, their books — covers, words, a cast member's own reading — and your
 * own back view) and shared art (the starry sky, the open and the closed book, the aurora snowfield, the sled, the book
 * lantern post, snowy pines — public/planets/pluto-show).
 * A book is shown as its DIGEST: its cover and title, then its first lines written out on the open pages (a cast book read
 * aloud by its maker); a tap / 〔よむ〕 opens the whole book in its maker's library, over the whole screen.
 *
 *  - 本の流れ星 (watch): a quiet starry snowy night over Pluto; books cross the sky as shooting stars with glowing tails;
 *    one slows in the middle, opens in the air, its pages flutter and its first lines are written out, its maker's figure
 *    sitting on the book; the cut-in with its title. Hands-free; ← → skip; a tap reads it.
 *  - 雪原のそり (play): you ride a little wooden sled (your own back view in it) down a gentle snowfield under the aurora;
 *    steer left / right (hold where to go / arrows / a tilt); books stand in the snow on glowing lantern posts, their
 *    makers beside them; pass close to one and the sled slows, its first lines float up; 〔よむ〕 opens the book; back
 *    from it, the ride goes on.
 *
 * Everything here is pure (tested in plutoShow.test.ts); the screen is components/player/PlutoShow.tsx.
 */
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { brushPhrases } from '@/lib/talk/brushType';

export type PlutoShowMode = 'meteor' | 'sled';

export const PLUTO_SHOW_MODES: readonly { id: PlutoShowMode; label: string; sub: string; blurb: string }[] = [
  { id: 'meteor', label: '本の流れ星', sub: '見て楽しむ', blurb: '本が流れ星になって夜空を横切る。空でひらいた本から、はじまりの言葉がこぼれてくる' },
  { id: 'sled', label: '雪原のそり', sub: '動かして遊ぶ', blurb: 'オーロラの下の雪原を、そりでゆっくり。雪に立つ本のランタンに寄ると、読める' },
];

export const PLUTO_SHOW_DIR = '/planets/pluto-show';
const P = (n: string) => `${PLUTO_SHOW_DIR}/${n}.webp`;
export const PLUTO_SHOW_PIC = {
  sky: P('sky'),
  skyWide: P('sky-wide'),
  bookOpen: P('book-open'),
  bookClosed: P('book-closed'),
  star: P('star'),
  aurora: P('aurora'),
  auroraWide: P('aurora-wide'),
  sled: P('sled'),
  post: P('post'),
  pines: ['a', 'b'].map((k) => P(`pine-${k}`)),
  drift: P('drift'),
  snowman: P('snowman'),
  cardMeteor: P('card-meteor'),
  cardSled: P('card-sled'),
} as const;

/** a box in a picture: left, top, width, height as fractions of the picture's width / height */
export type FracBox = readonly [number, number, number, number];

/**
 * where the pictures' magenta parts are (measured on export: scripts/show-modes/pluto-show-export.py writes
 * pluto-show/boxes.json) — these are the fallbacks until it is read
 */
export interface PlutoBoxes {
  /** the open book: its left and right page, its shape (width / height) */
  open: { left: FracBox; right: FracBox; aspect: number };
  /** the closed book: its cover */
  closed: { cover: FracBox; aspect: number };
  /** the lantern post: the cover in its frame */
  post: { cover: FracBox; aspect: number };
  /** the sled seen from behind: where a rider sits (the seat's middle x, the backrest's top y, as fractions) */
  sled: { seatX: number; backTop: number; aspect: number };
}
export const PLUTO_BOXES: PlutoBoxes = {
  open: { left: [0.199, 0.1511, 0.297, 0.4816], right: [0.5252, 0.1523, 0.2963, 0.4803], aspect: 1.6794 },
  closed: { cover: [0.1653, 0.0442, 0.7, 0.9134], aspect: 0.6763 },
  post: { cover: [0.3462, 0.221, 0.3832, 0.1991], aspect: 0.434 },
  sled: { seatX: 0.5, backTop: 0.54, aspect: 0.7641 },
};

/** a book in the show */
export interface ShowBook {
  person: HomePerson;
  work: HomeWork;
}

/** each person's books (newest first, up to `per` each), interleaved person by person in the home's order, at most `max` */
export function showBooks(people: readonly HomePerson[], per = 1, max = 14): ShowBook[] {
  const lists: ShowBook[][] = [];
  const seen = new Set<string>();
  for (const p of people) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const ws = p.works.slice(0, per);
    if (ws.length) lists.push(ws.map((work) => ({ person: p, work })));
  }
  const out: ShowBook[] = [];
  for (let r = 0; r < per; r++) for (const l of lists) if (l[r] && out.length < max) out.push(l[r]);
  return out;
}

/**
 * A book's first lines for its digest: the words of its first pages that have words, up to about `max` characters, cut
 * after a 。！？ (else at a 、, else with …) — never mid-word in a way that reads broken. Empty: the book has no words.
 */
export function excerptOf(pages: readonly { text: string }[], max = 70): string {
  const all = pages
    .map((p) => (p.text ?? '').trim())
    .filter(Boolean)
    .join('\n')
    .replace(/\n{2,}/g, '\n');
  if (all.length <= max) return all;
  const head = all.slice(0, max + 1);
  const end = Math.max(head.lastIndexOf('。'), head.lastIndexOf('！'), head.lastIndexOf('？'), head.lastIndexOf('!'), head.lastIndexOf('?'), head.lastIndexOf('」'));
  if (end >= max * 0.45) return all.slice(0, end + 1);
  const comma = Math.max(head.lastIndexOf('、'), head.lastIndexOf('\n'));
  if (comma >= max * 0.6) return all.slice(0, comma) + '…';
  return all.slice(0, max) + '…';
}

/** how many characters of `text` are written `t` seconds in, at `cps` a second (a line break counts as a short pause) */
export function typedAt(text: string, t: number, cps = 13): number {
  if (t <= 0) return 0;
  let budget = t * cps;
  let i = 0;
  while (i < text.length && budget > 0) {
    const ch = text[i];
    budget -= ch === '\n' ? 5 : '。！？、'.includes(ch) ? 3 : 1;
    if (budget >= 0) i++;
  }
  return i;
}

/** the next / previous index (wraps) */
export const stepOf = (i: number, d: number, n: number) => (n <= 0 ? 0 : (((i + d) % n) + n) % n);

/** a stable 0..1 from an integer */
export function hash01(i: number): number {
  let x = (i | 0) ^ 0x3c6ef372;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const easeOut = (p: number) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
const easeIn = (p: number) => Math.pow(clamp(p, 0, 1), 2.4);
const easeInOut = (p: number) => {
  const x = clamp(p, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

// ── 本の流れ星 ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * a book's turn (seconds): it falls in as a shooting star and slows (`fly`), opens in the air (`open`), stays open while
 * its first lines are written out (`read`, longer for a longer excerpt — readStay), closes (`close`) and shoots off
 * (`leave`); the next one comes `gap` after it has gone. `cut`: the cut-in's time before it slides away.
 */
export const METEOR = { fly: 2.4, open: 0.9, read: 9, close: 0.6, leave: 1.1, gap: 0.5, cut: 2.6 } as const;

export type MeteorPhase = 'fly' | 'open' | 'read' | 'close' | 'leave';

/** how long a book stays open: long enough to write out its excerpt and read it (between 6 and 13 s) */
export const readStay = (chars: number) => clamp(3.2 + chars / 9, 6, 13);

/** the phase a book is in `t` seconds into its turn (with its read time); 'done' after it has gone */
export function meteorPhaseAt(t: number, read: number = METEOR.read): { phase: MeteorPhase | 'done'; p: number } {
  const seq: [MeteorPhase, number][] = [
    ['fly', METEOR.fly],
    ['open', METEOR.open],
    ['read', read],
    ['close', METEOR.close],
    ['leave', METEOR.leave],
  ];
  let at = Math.max(0, t);
  for (const [ph, d] of seq) {
    if (at < d) return { phase: ph, p: at / d };
    at -= d;
  }
  return { phase: 'done', p: 1 };
}

/** the whole turn's length */
export const meteorTurn = (read: number = METEOR.read) => METEOR.fly + METEOR.open + read + METEOR.close + METEOR.leave;

/**
 * where the book is: `x`, `y` its centre (fractions of the screen), `s` its size (1 = resting size), `rot` its tilt
 * (radians), `open` how open it is (0 closed … 1 flat open), `tail` how long its shooting-star tail is (0 … 1). It falls in
 * from the upper right along a gentle curve and slows to rest a little above the middle, opens, then closes and shoots off
 * to the lower left. `at`: where it rests (x, y).
 */
export function meteorPose(phase: MeteorPhase | 'done', p: number, t: number, at: readonly [number, number] = [0.5, 0.42]): { x: number; y: number; s: number; rot: number; open: number; tail: number } {
  const bob = Math.sin(t * 1.1) * 0.006;
  const [ax, ay] = at;
  if (phase === 'fly') {
    const e = easeOut(p);
    const x = 1.25 - (1.25 - ax) * e;
    const y = -0.22 + (ay + 0.22) * e - Math.sin(e * Math.PI) * 0.05;
    return { x, y: y + bob * e, s: 0.32 + 0.68 * e, rot: -0.55 * (1 - e) + 0.02, open: 0, tail: 1 - easeOut(clamp((p - 0.35) / 0.65, 0, 1)) };
  }
  if (phase === 'open') return { x: ax, y: ay + bob, s: 1, rot: 0.02 * (1 - p), open: easeInOut(p), tail: 0 };
  if (phase === 'read') return { x: ax + Math.sin(t * 0.35) * 0.004, y: ay + bob, s: 1, rot: Math.sin(t * 0.6) * 0.012, open: 1, tail: 0 };
  if (phase === 'close') return { x: ax, y: ay + bob, s: 1, rot: 0, open: 1 - easeInOut(p), tail: 0 };
  if (phase === 'leave') {
    const e = easeIn(p);
    return { x: ax - (ax + 0.4) * e, y: ay + (1.15 - ay) * e * 0.85, s: 1 - 0.55 * e, rot: 0.5 * e, open: 0, tail: clamp(p * 2, 0, 1) };
  }
  return { x: -0.5, y: 1.2, s: 0.4, rot: 0.5, open: 0, tail: 0 };
}

/**
 * The open book's size on the screen, set by its PAGES (the painted book has wide sparkling margins): its width (and
 * height) and where it rests. Upright the two pages together are 96% of the width (the book's outer frame may run off the
 * edges — a close-up), a little high, the card under it; sideways the pages are at most 58% of the width (the card on the
 * right) and two thirds of the height, a little left of the middle. `pageW` / `pageH`: one page's size in px.
 */
export function meteorLayout(W: number, H: number, open: PlutoBoxes['open']): { w: number; h: number; at: [number, number]; wide: boolean; pageW: number; pageH: number } {
  const wide = W > H * 1.1;
  const span = open.right[0] + open.right[2] - open.left[0];
  const ph = Math.max(open.left[3], open.right[3]);
  const w = wide ? Math.min((W * 0.5) / span, ((H * 0.66) / ph) * open.aspect) : Math.min((W * 0.96) / span, ((H * 0.34) / ph) * open.aspect);
  const h = w / open.aspect;
  // the pages' middle on the screen's resting point (the book's own middle is a little off it when its frame is lopsided)
  const mid = (open.left[0] + span / 2 - 0.5) * w;
  const midY = (open.right[1] + ph / 2 - 0.5) * h;
  // stage 2 polish: a little left of the middle on a wide screen, so the card beside it clears the book's frame
  const ax = (wide ? W * 0.38 : W * 0.5) - mid;
  const ay = (wide ? H * 0.52 : H * 0.47) - midY;
  return { w, h, at: [ax / W, ay / H], wide, pageW: open.right[2] * w, pageH: ph * h };
}

/** how many characters of a book's first lines fit a page at a readable size (14 px upright on a phone), 36 … 110 */
export const pageRoom = (pageW: number, pageH: number, fs = 14) => Math.round(clamp((pageW * 0.86 * pageH * 0.84) / (fs * fs * 1.95 * 1.15), 36, 110));

/** the closed book flying: its height on the screen when it rests (it is then as tall as the open book) */
export const closedHeight = (openH: number) => openH * 1.04;

/** a shooting star crossing far behind (decoration): where it is at time t, or null between them; stable per slot */
export function farStar(slot: number, t: number, period = 3.4): { x: number; y: number; a: number; len: number; book: boolean } | null {
  const k = Math.floor(t / period) + slot * 7;
  const ph = (t / period) % 1;
  const r = hash01(k * 13 + slot);
  const dur = 0.42 + r * 0.25;
  if (ph > dur) return null;
  const q = ph / dur;
  const x0 = 0.2 + hash01(k * 3 + 1) * 1.0;
  const y0 = -0.05 + hash01(k * 5 + 2) * 0.35;
  return { x: x0 - q * 0.55, y: y0 + q * 0.32, a: Math.sin(q * Math.PI), len: 0.12 + r * 0.1, book: hash01(k * 7) > 0.55 };
}

// ── 雪原のそり ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The snowfield's world: x across (−1 … +1 where you may ride), z ahead (downhill). The camera rides behind and above the
 * sled, the horizon fixed where the painted snowfield meets the hills. Slower and calmer than Venus' surf.
 */
export const SLED = {
  /** gliding speed (world units a second); while a book's words are up it slows to `slow` of it */
  speed: 5.2,
  slow: 0.35,
  /** the camera's height above the snow and how far behind the sled it is */
  camH: 1.1,
  camBack: 2.0,
  /** the focal length as a share of the screen's shorter side */
  focal: 0.95,
  /** how far ahead things are drawn */
  far: 46,
  /** where the horizon is (share of the screen's height): the painted snowfield's horizon */
  horizon: 0.5,
  /** steering: the steepest heading (radians), how fast it follows the steer (1/s) */
  maxHeading: 0.62,
  turn: 2.4,
  /** a book lantern post every this much z; how near its side you must pass for its words to come up */
  postGap: 24,
  near: 0.55,
  /** a pine / drift every this much z on each side */
  treeGap: 3.6,
} as const;

export interface Sled {
  x: number;
  /** heading (radians: + to the right) */
  h: number;
  z: number;
}

/** a step of the sled: the steer (−1 … 1) sets the heading it turns towards (smoothly, a sled is heavy); the edges turn it back */
export function stepSled(s: Sled, steer: number, dt: number, speed: number = SLED.speed): Sled {
  const want = clamp(steer, -1, 1) * SLED.maxHeading;
  let h = s.h + (want - s.h) * (1 - Math.exp(-SLED.turn * dt));
  let x = s.x + Math.sin(h) * speed * 0.3 * dt;
  if (x > 1) {
    x = 1;
    h = Math.min(h, -0.04);
  } else if (x < -1) {
    x = -1;
    h = Math.max(h, 0.04);
  }
  return { x, h, z: s.z + Math.cos(h) * speed * dt };
}

/** drag steering: where the finger is across the screen, −1 (left edge) … +1 (right edge), a dead middle */
export function dragSteer(px: number, W: number): number {
  const v = clamp(((px / Math.max(1, W)) * 2 - 1) * 1.3, -1, 1);
  return Math.abs(v) < 0.08 ? 0 : v;
}

/** how wide one world unit across is drawn: wider on a wide screen */
export const sledXScale = (W: number, H: number) => 0.85 + 0.45 * clamp((W / H - 0.5) / 0.8, 0, 1);

/** world → screen: the point (x, height y above the snow) at depth dz ahead of the camera; null behind it */
export function sledProject(x: number, y: number, dz: number, camX: number, W: number, H: number): { sx: number; sy: number; s: number } | null {
  if (dz <= 0.05) return null;
  const f = Math.min(W, H) * SLED.focal;
  const s = f / dz;
  return { sx: W / 2 + (x - camX) * s * sledXScale(W, H), sy: H * SLED.horizon + (SLED.camH - y) * s, s };
}

export interface Post {
  /** its number (z = n × postGap) */
  n: number;
  z: number;
  /** where across it stands */
  x: number;
  /** which book */
  book: number;
}

/** the posts in [z0, z1): one every postGap, standing left or right of the middle in turn (stable), the books in turn */
export function postsIn(z0: number, z1: number, books: number): Post[] {
  if (books <= 0) return [];
  const out: Post[] = [];
  const g = SLED.postGap;
  for (let n = Math.max(1, Math.ceil(z0 / g)); n * g < z1; n++) {
    const side = n % 2 ? -1 : 1;
    out.push({ n, z: n * g, x: side * (0.35 + hash01(n * 23 + 5) * 0.45), book: (n - 1) % books });
  }
  return out;
}

/** the post coming up (the nearest ahead within `reach`), else null */
export const postAhead = (z: number, books: number, reach: number = SLED.far) => postsIn(z, z + reach, books)[0] ?? null;

/** did the sled pass this post near enough (close across as it crossed the post's z)? */
export const passedNear = (prevZ: number, s: Sled, p: Post) => prevZ < p.z && s.z >= p.z && Math.abs(s.x - p.x) <= SLED.near;

/** how far across the post's sign is from the sled's line, as a −1 … 1 hint for the edge arrow (0: right in line) */
export const postLean = (s: Sled, p: Post) => clamp((p.x - s.x) / 1.2, -1, 1);

export interface TreeSlot {
  side: -1 | 1;
  z: number;
  /** which picture: 0, 1 the pines, 2 the drift, 3 the snowman */
  pic: number;
  /** how far out beyond the rideable snow (world x beyond 1) and its size */
  out: number;
  size: number;
}

/** the pines, drifts and the odd snowman along both sides in [z0, z1), stable for each slot */
export function treesIn(z0: number, z1: number): TreeSlot[] {
  const out: TreeSlot[] = [];
  const g = SLED.treeGap;
  for (let i = Math.floor(z0 / g); i * g < z1; i++) {
    for (const side of [-1, 1] as const) {
      const r = hash01(i * 2 + (side > 0 ? 1 : 0) + 307);
      const z = i * g + (side > 0 ? g / 2 : 0) + r * 1.1;
      if (z < z0 || z >= z1) continue;
      const k = hash01(i * 17 + side * 3);
      const pic = k < 0.42 ? 0 : k < 0.8 ? 1 : k < 0.95 ? 2 : 3;
      out.push({ side, z, pic, out: 0.5 + hash01(i * 11 + side) * 2.4, size: pic >= 2 ? 0.6 + r * 0.3 : 1.2 + hash01(i * 5 + side * 7) * 1.1 });
    }
  }
  return out;
}

/** the sled's lean in the turn (radians), from its heading */
export const sledLean = (h: number) => clamp(h * 0.5, -0.28, 0.28);

// ═══ line breaks (stage 2 polish, client 2026-12-14: 冥王星 — 縦の改行で読点が行頭にくる) ═══════════════════════════════

/** a zero-width space: the only place a `word-break: keep-all` page may wrap */
export const WRAP = '​';

/**
 * The text with a break chance after each phrase (文節, BudouX via brushPhrases) and nowhere else, so a page never starts a
 * line with 「、」「。」 or cuts a word in two (「KIMORINは｜、なんでも」「だい｜はつめい」 were seen). Newlines stay.
 * Use with `word-break: keep-all` and `overflow-wrap: break-word` (only an overlong latin word may still be cut).
 */
export function phraseWrap(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      if (!line.trim()) return line;
      const lead = line.match(/^\s*/)?.[0] ?? '';
      // a one-letter piece joins the one before (BudouX sometimes cuts 「まいに｜ち」)
      const out: string[] = [];
      for (const ph of brushPhrases(line)) {
        if (out.length && [...ph.trim()].length <= 1) out[out.length - 1] += ph;
        else out.push(ph);
      }
      return lead + out.join(WRAP);
    })
    .join('\n');
}

/** where the n-th character of `text` sits in phraseWrap(text) (the typed-out part of a page) */
export function wrappedAt(wrapped: string, n: number): number {
  let seen = 0;
  let i = 0;
  while (i < wrapped.length && seen < n) {
    if (wrapped[i] !== WRAP) seen++;
    i++;
  }
  // a break chance right after the typed part belongs to it (the caret stays at the phrase's end)
  while (i < wrapped.length && wrapped[i] === WRAP) i++;
  return i;
}

/** a phrase's width in ems (a latin letter or digit about 0.6, everything else 1) */
const emsOf = (t: string) => [...t].reduce((a, c) => a + (/[\x20-\x7e]/.test(c) ? 0.6 : 1), 0);

/**
 * The biggest font size (px) at which the longest phrase of `text` still fits on one line of `width` px — so the page
 * never has to cut a phrase (where 「、」 could end up at a line's start). Never below `lo`.
 */
export function phraseFitFont(text: string, width: number, lo = 10): number {
  let widest = 1;
  for (const line of phraseWrap(text).split('\n')) for (const p of line.split(WRAP)) widest = Math.max(widest, emsOf(p.trim()));
  return Math.max(lo, Math.floor(width / widest));
}
