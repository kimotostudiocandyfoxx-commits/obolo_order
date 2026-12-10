import type { FxDial } from './director';

/**
 * client 2026-12-10 — the speaker push (ダチ 1:1 and groups): when someone starts speaking the camera snaps in on them,
 * big (bust-up or waist-up), with a quick "ギュン" — a fast push that overshoots a little and settles, with a motion-blur
 * feel — and pulls back out when they finish. So it never gets monotonous:
 *  - the push varies (straight, a slight arc, a dutch angle, from a listener's reaction), never the same twice running
 *  - a long line does not just hold: a slow drift, a reframe at sentence breaks, a cutaway to a listener's reaction
 *    mid-line (a group), a change in the sky now and then
 *  - the same speaker again stays in, reframed (not out and back in)
 *  - a quick back-and-forth of short lines: fast whip cuts
 * The 演出 dial: ひかえめ is a gentle waist-up ease-in (no overshoot, blur, angles or cutaways); reduced motion only
 * breathes; the lite tier (adaptive quality) drops the blur and the zoom lines. Pure (the tests: speakerPush.test.ts) —
 * the stage (components/talk/TalkScene.tsx) plans each line as it starts and frames it with `pushFrame`.
 */

export type PushStyle = 'straight' | 'arc' | 'dutch' | 'reaction' | 'whip' | 'stay' | 'breath';
export type PushSize = 'bust' | 'waist';
export type PushBeatKind = 'reframe' | 'cutaway' | 'sky';

export interface PushBeat {
  /** ms after the line starts */
  atMs: number;
  kind: PushBeatKind;
  /** how long it lasts (a cutaway; 0 = until the next beat) */
  ms: number;
  /** a reframe: the new size and a nudge off centre (-1 left … 1 right) */
  size?: PushSize;
  dx?: number;
  /** a cutaway: whose reaction */
  on?: string;
}

export interface PushShot {
  /** whom the camera is on */
  on: string;
  style: PushStyle;
  size: PushSize;
  /** an arc's side (the push swings in from it) */
  arc: -1 | 0 | 1;
  /** a dutch angle (degrees) */
  tilt: number;
  /** the push's duration (ms) */
  inMs: number;
  /** a little past the mark, then settle */
  overshoot: boolean;
  /** the motion-blur feel on the push */
  blur: boolean;
  /** radial zoom lines flash with the push (つよめ) */
  lines: boolean;
  /** a whip's direction (the new speaker's side) */
  whip: -1 | 0 | 1;
  /** a reaction push: the listener first, for `fromMs` */
  from: string | null;
  fromMs: number;
  /** how far toward the full size (ひかえめ: part of the way; reduced motion: a breath) */
  reach: number;
  /** a slow push inside the shot while the line plays (scale at the end of the line, 1 = none) */
  drift: number;
  /** the pull back after the line (ms) */
  outMs: number;
  beats: PushBeat[];
}

export interface PushMemory {
  styles: PushStyle[];
  sizes: PushSize[];
  /** the last arc's side (the next arc swings from the other) */
  arc: -1 | 0 | 1;
  /** lines since the last cutaway / sky change */
  sinceCutaway: number;
  sinceSky: number;
  /** who was cut away to lately (the reactions go round) */
  cutTo: string[];
}

export const freshPush = (): PushMemory => ({ styles: [], sizes: [], arc: 0, sinceCutaway: 99, sinceSky: 99, cutTo: [] });

export interface PushIn {
  who: string;
  /** the line before: its speaker, how long it lasted, and how long ago it ended when this one starts (ms) */
  prevWho?: string | null;
  prevDurMs?: number | null;
  gapMs?: number | null;
  /** this line's length (ms) and where its sentences break (ms from its start) */
  durMs: number;
  breaksMs?: readonly number[];
  /** the others on the stage who can react (not you when your figure is the back view) */
  listeners: readonly string[];
  level: FxDial;
  reduced?: boolean;
  /** the adaptive quality's lite tier */
  lite?: boolean;
  /** your own line (your back in the foreground: only a breath) */
  self?: boolean;
  group?: boolean;
  /** the director's extra move for this line (lib/talk/director.ts): a tilt there is the dutch here, a punch a harder push */
  cam?: string;
  /** the new speaker's side relative to the last (a whip turns that way) */
  side?: -1 | 1;
}

export const PUSH = {
  /** quick exchanges: both lines shorter than this, the next starting within `rapidGap` */
  rapidLine: 2600,
  rapidGap: 1500,
  /** a line this long gets a drift; longer, a cutaway; longer still, a sky change */
  longLine: 3400,
  cutawayLine: 5200,
  skyLine: 6500,
  cutawayMs: 950,
  /** a reframe at a sentence break at least this far from the start and the end */
  breakMargin: 900,
  inMs: { strong: 300, normal: 360, calm: 650, whip: 190 },
  outMs: { strong: 520, normal: 600, calm: 800 },
  reactionMs: 620,
  calmReach: 0.42,
  /** bust / waist: the share of the figure's box from its head top shown in the frame */
  crop: { bust: 0.4, waist: 0.6 },
  /** a measured figure's crop is at most this share of it (from over its head to its feet) */
  cropMost: { bust: 0.42, waist: 0.62 },
  maxScale: 2.4,
  reducedMax: 1.06,
} as const;

const NEW_PUSHES: readonly PushStyle[] = ['straight', 'arc', 'dutch', 'reaction'];

/**
 * Plan one line's shot and update the memory (the caller keeps the memory per talk). `rand` makes the small choices;
 * seeded by the caller from the line's id so a line keeps its shot on a replay.
 */
export function planPush(l: PushIn, mem: PushMemory, rand: () => number = Math.random): { shot: PushShot; mem: PushMemory } {
  const calm = l.level === 'calm';
  const strong = l.level === 'strong';
  const quiet = calm || !!l.reduced;
  const same = !!l.prevWho && l.prevWho === l.who;
  const others = l.listeners.filter((x) => x !== l.who);
  const rapid = !same && !!l.prevWho && (l.gapMs ?? Infinity) <= PUSH.rapidGap && l.durMs <= PUSH.rapidLine && (l.prevDurMs ?? Infinity) <= PUSH.rapidLine;
  const last = mem.styles[mem.styles.length - 1];

  let style: PushStyle;
  if (l.self) style = 'breath';
  else if (same) style = 'stay';
  else if (quiet) style = 'straight';
  else if (rapid) style = 'whip';
  else {
    // the director's tilt is the dutch; a reaction needs someone to react; the dutch is つよめ's (or the director's)
    const wants = l.cam === 'tilt' && last !== 'dutch' ? 'dutch' : null;
    const can = NEW_PUSHES.filter((s) => (s !== 'reaction' || (others.length > 0 && l.durMs > PUSH.rapidLine)) && (s !== 'dutch' || strong));
    // not the last push, nor (when there is room) the one before it — two kinds never just alternate
    const recent = mem.styles.slice(-2);
    const pool = can.filter((s) => !recent.includes(s)).length ? can.filter((s) => !recent.includes(s)) : can.filter((s) => s !== last);
    const weights: Record<string, number> = { straight: 3, arc: 3, dutch: 1.4, reaction: l.group ? 2.4 : 1.6 };
    style = wants ?? pickWeighted(pool.length ? pool : ['straight'], weights, rand);
  }

  // the size: bust for a new speaker (waist after a bust two lines running, and ひかえめ always waist); a stay flips it
  const lastSize = mem.sizes[mem.sizes.length - 1];
  let size: PushSize = calm ? 'waist' : 'bust';
  if (!calm && style === 'stay') size = lastSize === 'bust' ? 'waist' : 'bust';
  else if (!calm && lastSize === 'bust' && mem.sizes[mem.sizes.length - 2] === 'bust') size = 'waist';
  if (l.cam === 'punch' && !quiet) size = 'bust';

  const arc: -1 | 0 | 1 = style === 'arc' ? (mem.arc === 1 ? -1 : mem.arc === -1 ? 1 : rand() < 0.5 ? -1 : 1) : 0;
  const tilt = style === 'dutch' ? (rand() < 0.5 ? -1 : 1) * (strong ? 6 : 4) : 0;
  const whip: -1 | 0 | 1 = style === 'whip' ? (l.side ?? 1) : 0;
  const from = style === 'reaction' ? others[Math.floor(rand() * others.length) % others.length] : null;
  const level = calm ? 'calm' : strong ? 'strong' : 'normal';
  const inMs = l.reduced ? 400 : style === 'whip' ? PUSH.inMs.whip : style === 'stay' ? 640 : PUSH.inMs[level];
  const reach = l.self ? 0.2 : l.reduced ? 0.12 : calm ? PUSH.calmReach : 1;

  // --- a long line: drift, reframes at sentence breaks, a cutaway, a sky change ---------------------------------------
  const beats: PushBeat[] = [];
  const long = l.durMs >= PUSH.longLine;
  const drift = l.reduced ? 1 : long ? (calm ? 1.025 : 1.05) : calm ? 1 : 1.02;
  let sinceCutaway = mem.sinceCutaway + 1;
  let sinceSky = mem.sinceSky + 1;
  let cutTo = mem.cutTo;
  if (long && !l.reduced && !l.self) {
    // reframes at the sentence breaks (not too near the start, the end, or each other)
    let flip = size;
    let lastAt = -Infinity;
    let side = rand() < 0.5 ? -1 : 1;
    for (const b of l.breaksMs ?? []) {
      if (b < PUSH.breakMargin || b > l.durMs - PUSH.breakMargin || b - lastAt < 1400) continue;
      flip = calm ? 'waist' : flip === 'bust' ? 'waist' : 'bust';
      beats.push({ atMs: Math.round(b), kind: 'reframe', ms: 0, size: flip, dx: calm ? 0 : side * 0.5 });
      side = -side;
      lastAt = b;
    }
    // no break to reframe at: one reframe in the middle anyway (a long hold never just sits)
    if (!beats.length) beats.push({ atMs: Math.round(l.durMs * 0.5), kind: 'reframe', ms: 0, size: calm ? 'waist' : size === 'bust' ? 'waist' : 'bust', dx: calm ? 0 : (rand() < 0.5 ? -0.5 : 0.5) });
    // a listener's reaction mid-line (round the listeners, not too often)
    if (!quiet && others.length && l.durMs >= PUSH.cutawayLine && mem.sinceCutaway >= 1) {
      const fresh = others.filter((o) => !mem.cutTo.includes(o));
      const pool = fresh.length ? fresh : others;
      const on = pool[Math.floor(rand() * pool.length) % pool.length];
      // between the reframes, around 40–55% of the line
      const at = Math.round(l.durMs * (0.4 + rand() * 0.15));
      beats.push({ atMs: at, kind: 'cutaway', ms: PUSH.cutawayMs, on });
      sinceCutaway = 0;
      cutTo = [...mem.cutTo, on].slice(-Math.max(1, others.length - 1));
    }
    if (!quiet && l.durMs >= PUSH.skyLine && mem.sinceSky >= 2) {
      beats.push({ atMs: Math.round(l.durMs * 0.62), kind: 'sky', ms: 0 });
      sinceSky = 0;
    }
    beats.sort((a, b) => a.atMs - b.atMs);
    // a cutaway never lands on top of a reframe: the reframe moves after it
    for (const c of beats.filter((b) => b.kind === 'cutaway'))
      for (const r of beats) if (r.kind === 'reframe' && r.atMs >= c.atMs - 300 && r.atMs <= c.atMs + c.ms + 300) r.atMs = c.atMs + c.ms + 320;
    beats.sort((a, b) => a.atMs - b.atMs);
  }

  const shot: PushShot = {
    on: l.who,
    style,
    size,
    arc: quiet ? 0 : arc,
    tilt: quiet ? 0 : tilt,
    inMs,
    overshoot: !quiet && !l.self && style !== 'stay',
    blur: !quiet && !l.lite && !l.self && style !== 'stay',
    lines: strong && !l.lite && !l.reduced && !l.self && (style === 'straight' || style === 'whip' || l.cam === 'punch'),
    whip: quiet ? 0 : whip,
    from: quiet ? null : from,
    fromMs: from && !quiet ? PUSH.reactionMs : 0,
    reach,
    drift,
    outMs: l.reduced ? 400 : PUSH.outMs[level],
    beats,
  };
  const next: PushMemory = {
    styles: [...mem.styles, style].slice(-6),
    sizes: [...mem.sizes, size].slice(-4),
    arc: arc || mem.arc,
    sinceCutaway,
    sinceSky,
    cutTo,
  };
  return { shot, mem: next };
}

function pickWeighted<T extends string>(pool: readonly T[], weights: Record<string, number>, rand: () => number): T {
  const total = pool.reduce((s, p) => s + (weights[p] ?? 1), 0);
  let roll = rand() * total;
  for (const p of pool) {
    roll -= weights[p] ?? 1;
    if (roll <= 0) return p;
  }
  return pool[pool.length - 1];
}

/** where the shot is at `tMs` into the line: whom, how big, the nudge, and whether a cutaway is on */
export function pushAt(shot: PushShot, tMs: number): { on: string; size: PushSize; dx: number; cutaway: boolean; reaction: boolean; key: string } {
  if (shot.from && tMs < shot.fromMs) return { on: shot.from, size: 'waist', dx: 0, cutaway: false, reaction: true, key: 'from' };
  let size = shot.size;
  let dx = 0;
  let key = 'in';
  for (let k = 0; k < shot.beats.length; k++) {
    const b = shot.beats[k];
    if (b.atMs > tMs) break;
    if (b.kind === 'reframe') {
      size = b.size ?? size;
      dx = b.dx ?? 0;
      key = `r${k}`;
    } else if (b.kind === 'cutaway' && b.on && tMs < b.atMs + b.ms) return { on: b.on, size: 'waist', dx: 0, cutaway: true, reaction: false, key: `c${k}` };
  }
  return { on: shot.on, size, dx, cutaway: false, reaction: false, key };
}

export interface PushGeom {
  /** the screen */
  w: number;
  h: number;
  /** the stage's box on the screen (its top, its height) */
  stageTop: number;
  stageH: number;
  /** the lowest the words reach on the screen (px from the top): the framed head never rises above it */
  wordsBottom: number;
  /** the one framed: where they stand (0..1 of the width), their box's bottom above the stage's and its height (px) */
  x: number;
  bottom: number;
  boxH: number;
  /** the figure's size in its box (TalkPerson.scale; its picture stands on the box's bottom) */
  scale?: number;
  /** the face's centre in their box (0..1 from its top) — used when the picture was not measured */
  headAt: number;
  /**
   * the picture as measured (lib/talk/figureBox.ts, fractions of its height): the head's top (ears and hair included),
   * the neck, the feet; and the head's middle off the box's centre line (px)
   */
  fig?: { top: number; neck: number; b: number; dx?: number } | null;
}

/** where the crop of a figure starts and ends, in the stage's px (a little room over the head) */
export function cropOf(g: PushGeom, size: PushSize): { top: number; bottom: number; feet: number; cx: number } {
  const figH = g.boxH * (g.scale ?? 1);
  const picTop = g.stageH - g.bottom - figH;
  const cx = g.x * g.w + (g.fig?.dx ?? 0);
  if (g.fig && g.fig.neck > g.fig.top) {
    const head = Math.max(0.04, g.fig.neck - g.fig.top);
    const feet = picTop + figH * Math.min(1, g.fig.b);
    const top = picTop + figH * Math.max(0, g.fig.top - head * 0.2);
    // bust: the chest (about 1.6 heads under the neck, as the cut-ins); waist: about 3.4 — and never more than a share of
    // the figure (a cloak or a hood hides the neck: the measure then takes a third of the figure for the head)
    const under = size === 'bust' ? 1.6 : 3.4;
    const most = top + (feet - top) * (size === 'bust' ? PUSH.cropMost.bust : PUSH.cropMost.waist);
    return { top, bottom: Math.min(feet, most, picTop + figH * (g.fig.neck + head * under)), feet, cx };
  }
  const top = picTop + figH * Math.max(0, g.headAt - 0.12);
  return { top, bottom: top + figH * PUSH.crop[size], feet: g.stageH - g.bottom, cx };
}

/**
 * The frame for a push: a scale about the framed one's head top and a move, in the stage's own px (transform-origin
 * ox/oy, then translate tx/ty and scale s). The frame fills the room between the words and the stage's bottom with the
 * crop (bust / waist) — never higher than the words, so the lyric line always stays clear — and never lifts the feet
 * off the floor when it is only part of the way in.
 */
export function pushFrame(g: PushGeom, size: PushSize, o: { reach?: number; dx?: number; max?: number } = {}): { ox: number; oy: number; s: number; tx: number; ty: number } {
  const reach = Math.max(0, Math.min(1, o.reach ?? 1));
  const c = cropOf(g, size);
  const roomTop = g.wordsBottom - g.stageTop + 10;
  const room = Math.max(40, g.stageH - roomTop);
  const full = Math.max(1, Math.min(o.max ?? PUSH.maxScale, room / Math.max(1, c.bottom - c.top)));
  const s = 1 + (full - 1) * reach;
  // the head up to the room's top (only as far as the feet stay down), or down out of the words
  const ty = Math.max(roomTop - c.top, (c.feet - c.top) * (1 - s)) * (c.top < roomTop ? 1 : reach);
  const aim = g.w / 2 + (o.dx ?? 0) * g.w * 0.12;
  const tx = (aim - c.cx) * (0.35 + 0.65 * reach);
  return { ox: c.cx, oy: c.top, s, tx, ty };
}
