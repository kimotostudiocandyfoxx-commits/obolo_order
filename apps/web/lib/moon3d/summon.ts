import type { ChatApi, ChatThreadSummary } from '@/lib/core/chat/types';
import { chatFigureId } from './chatFlow';

/**
 * THE SUMMON PAD (召喚台): the chat list of the Moon lives on a round pad next to the sofa. Tap / walk onto it: the past chats stand there as small HOLOGRAMS (one in the
 * middle, the neighbours on a shallow arc, smaller and fainter), the player swipes sideways to bring the next one to the middle, taps the middle one (or よぶ) and that
 * friend is summoned: the hologram solidifies, the real friend rises out of the pad and the existing tap-to-chat flow starts. Pure logic here (tested): the entry order,
 * the carousel (drag, momentum, snap), the hologram slots, the summon state machine and its timings, the pad's place. The look is components/moon3d/SummonPad.tsx.
 * ?summon=1 (default) | 0   ?pad=1|2|3 (the pad design)   ?picker=holo (default) | faces (round portraits at the bottom, for comparison)
 */
export type SummonKind = 'friend' | 'group';
export type SummonEntry = {
  /** friend: the user id (the plaza's friend id) · group: the thread id (Bati is not in the list: tap Bati himself) */
  id: string;
  kind: SummonKind;
  name: string;
  /** the picture it wears: a test chibi id (public/lab/chibi2d/<fig>.webp), or a group */
  fig: string;
  /** a group's member pictures (2-3 small figures) */
  members?: string[];
  /** unread count: only whether it is above 0 is ever shown (the crescent mark, never a number) */
  unread: number;
  /** ms of the last message, null = never chatted */
  lastAt: number | null;
};
/** where the entries come from: the mock now, the core's chat list later (same shape; `next` is the cursor for the next page) */
export interface SummonSource {
  list(o: { cursor?: string | null; limit: number }): Promise<{ items: SummonEntry[]; next: string | null }>;
}

/** ?summon=0 turns it off; default on */
export const summonOn = (q: string | null) => q !== '0';
export type PadVariant = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** the default pad: 1 = the stone dish with the rune ring and the concentric rings */
export const PAD_DEFAULT: PadVariant = 9; // the modelled cloud clam (Tripo GLB of the owner's concept s3); it falls back to 8 (the procedural clam) if the GLB does not load
export const padVariantFrom = (q: string | null): PadVariant => {
  if (q === '5a') return 5; if (q === '5b') return 7; if (q === '5c') return 8; // the shell family: 5 = 5a classic scallop, 7 = 5b conch, 8 = 5c cloud clam
  const n = Number(q);
  return Number.isInteger(n) && n >= 1 && n <= 9 ? (n as PadVariant) : PAD_DEFAULT;
};
export type PickerMode = 'holo' | 'faces';
export const pickerFrom = (q: string | null): PickerMode => (q === 'faces' ? 'faces' : 'holo');

// ---- the pad's place ----------------------------------------------------------------------------------------------------------------------------
/**
 * avatar heights. DIAGONALLY to the sofa's RIGHT (owner): about 33 degrees off the sofa's forward axis (+z), just outside the cloud ring (2.3) so it never overlaps it, clear of the side table
 * (1.2, 1.05), the sofa's box (half 1.55 x 1.15) and the front seat approach, and in the plaza's first view. r = 0.85 (the modelled clam is scaled to it). A PORTRAIT phone sees only ~2.8 heights across, so
 * the first view pans PORTRAIT_PAN to the right and the hero starts START_X to the right of the centre line (both only on a narrow screen / the start); see moonWorld.ts. It is inside the glass
 * dome's footprint (r 6.2): the dome only rises while lying on the sofa.
 */
export const PAD = { x: 2.1, z: 3.0, r: 0.85, top: 0.2, /** the vision's open radius (the ring bands the holograms stand in) */ visionR: 2.3, /** the hero steps aside to here (relative to the pad centre) while the picker is open */ heroSpot: { x: -2.1, z: 1.4 } } as const;
/** the first view of a portrait screen is shifted this many heights to the right (the camera looks past the hero toward the pad), and the hero starts this far right of the centre line */
export const PORTRAIT_PAN = 0.4;
export const START_X = 0.5;
export const isPortraitView = (w: number, h: number) => w < h * 0.8;
/** Jupiter units per avatar height is HERO_H = 2.9 (feel.ts); the plaza's friend placement works in those */
/** the pad is SOLID: nobody walks into the shell. The collider (avatar heights) covers the bowl (the modelled clam's outer radius is 1.15 x the pad radius) plus the walker's own radius */
export const PAD_BODY = 1.2;
export const padColliderR = (walkerR: number) => PAD.r * PAD_BODY + walkerR;
/** the picker opens when the hero stands near the pad's rim (within RIM_NEAR of the collider) and has stopped for DWELL seconds; a tap on the pad always opens it */
export const RIM_NEAR = 0.6, RIM_DWELL = 0.4, RIM_STOP_SPEED = 0.5;
export const nearPadRim = (x: number, z: number, walkerR: number) => Math.hypot(x - PAD.x, z - PAD.z) - padColliderR(walkerR) < RIM_NEAR;
/** the gap between the hero's edge and the collider (avatar heights) */
export const padGap = (x: number, z: number, walkerR: number) => Math.hypot(x - PAD.x, z - PAD.z) - padColliderR(walkerR);
/**
 * THE DWELL TRIGGER'S RE-ARM RULE (owner 12/21: pressing back closed nothing, the picker came straight back): the hero's front slot lies inside the rim zone, so the dwell fired again the moment the
 * picker closed. Now the trigger is DISARMED whenever the pad opens (by dwell or by a tap) and only re-arms once the hero has been farther than REARM_GAP from the collider (it has left the zone);
 * a deliberate tap on the pad opens it regardless. After the picker closes the hero also walks out to `padExitSpot`, beyond the re-arm gap.
 */
export const REARM_GAP = RIM_NEAR + 0.5;
export type Dwell = { armed: boolean; t: number };
export const dwellIdle = (): Dwell => ({ armed: true, t: 0 });
export function dwellStep(s: Dwell, o: { dt: number; gap: number; stopped: boolean; plaza: boolean; open: boolean }): { s: Dwell; fire: boolean } {
  if (o.open) return { s: { armed: false, t: 0 }, fire: false };
  const armed = s.armed || o.gap > REARM_GAP;
  if (!armed) return { s: { armed, t: 0 }, fire: false };
  const near = o.plaza && o.gap < RIM_NEAR && o.stopped;
  const t = near ? s.t + o.dt : 0;
  if (t >= RIM_DWELL) return { s: { armed: false, t: 0 }, fire: true };
  return { s: { armed, t }, fire: false };
}
/** where the hero steps out to when the picker closes: in front of the shell, outside the re-arm gap */
export function padExitSpot(colliderR: number, yaw = PAD_YAW): { x: number; z: number } {
  const f = padFront(yaw), d = colliderR + REARM_GAP + 0.4;
  return { x: PAD.x + f.x * d - f.z * HERO_SLOT.left, z: PAD.z + f.z * d + f.x * HERO_SLOT.left };
}
/** a point (avatar heights) pushed out of the collider radius round the pad (radially; a point at the dead centre goes out the front, toward +z) */
export function outsidePad(x: number, z: number, r: number): { x: number; z: number } {
  const dx = x - PAD.x, dz = z - PAD.z, d = Math.hypot(dx, dz);
  if (d >= r) return { x, z };
  const l = d < 1e-4 ? 1 : d;
  return { x: PAD.x + (d < 1e-4 ? 0 : dx / l) * r, z: PAD.z + (d < 1e-4 ? 1 : dz / l) * r };
}
export const PAD_J = (hero: number) => ({ x: PAD.x * hero, z: PAD.z * hero, r: PAD.r * hero });
/** nudge a friend's anchor (Jupiter units, circle radius rad) out of the pad's disc plus a margin; `hero` = HERO_H */
export function avoidPad(ax: number, az: number, rad: number, hero: number, margin = 1.2): { ax: number; az: number } {
  const p = PAD_J(hero), need = p.r + rad + margin + 0.8 * hero * 0.3;
  const dx = ax - p.x, dz = az - p.z, d = Math.hypot(dx, dz);
  if (d >= need) return { ax, az };
  const l = d || 1;
  return { ax: p.x + (d ? dx / l : 1) * need, az: p.z + (d ? dz / l : 0) * need };
}
/** is the point (avatar heights) on the pad (the walk-on test, with a margin factor) */
export const onPad = (x: number, z: number, k = 0.7) => Math.hypot(x - PAD.x, z - PAD.z) < PAD.r * k;

// ---- the entries: order, picking ---------------------------------------------------------------------------------------------------------------
/** the picture of a friend entry (the 12 test chibis: a stable hash of the id, as the flat chat does) */
export const figOf = (userId: string) => chatFigureId(userId);
/**
 * Every chat by recency: the most recent first (the carousel starts on it), never-chatted last (by name, stable). Groups sort in with the rest by their last message. Bati is NOT listed (owner): tap Bati himself.
 */
export function orderEntries(list: SummonEntry[]): SummonEntry[] {
  const rest = list.filter((e) => (e.kind as string) !== 'bati'); // a stray Bati entry is dropped: the picker lists friends (and group clusters) only
  rest.sort((a, b) => (b.lastAt ?? -Infinity) - (a.lastAt ?? -Infinity) || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
  return rest;
}
/** the carousel starts on the most recent FRIEND (a group cluster ahead of it is one swipe to the left) */
export const startIndex = (list: SummonEntry[]) => Math.max(0, list.findIndex((e) => e.kind === 'friend'));
/** merge a streamed-in page into the row: no duplicates (the newer copy wins), the order rules above */
export function mergeEntries(have: SummonEntry[], more: SummonEntry[]): SummonEntry[] {
  const m = new Map<string, SummonEntry>();
  for (const e of have) m.set(`${e.kind}:${e.id}`, e);
  for (const e of more) m.set(`${e.kind}:${e.id}`, e);
  return orderEntries([...m.values()]);
}
/** the first row shown (about 12), more stream in as the carousel nears its end */
export const FIRST_PAGE = 12;
export const STREAM_AHEAD = 4;
export const needMore = (centre: number, loaded: number, hasNext: boolean) => hasNext && centre >= loaded - 1 - STREAM_AHEAD;

/** the mock source over the chat API (ring + threads): ?data=mock. The real list plugs in by implementing SummonSource on the core's chat API (the same two calls). */
export function mockSummonSource(api: Pick<ChatApi, 'ring' | 'threads'>, nameOf: (id: string) => string, now = () => Date.now()): SummonSource {
  void now;
  return {
    async list({ cursor, limit }) {
      const items: SummonEntry[] = [];
      if (!cursor) {
        const t = await api.threads({ limit: 50 });
        for (const th of t.items) {
          const e = entryOfThread(th, nameOf);
          if (e) items.push(e);
        }
        // friends without a thread (never chatted) come after, from the ring
        const r = await api.ring({ limit: 50 });
        const have = new Set(items.filter((i) => i.kind === 'friend').map((i) => i.id));
        for (const f of r.items) if (!have.has(f.userId)) items.push({ id: f.userId, kind: 'friend', name: f.displayName, fig: figOf(f.userId), unread: f.unread, lastAt: f.lastChatAt ? Date.parse(f.lastChatAt) : null });
      }
      void limit;
      const all = orderEntries(items);
      const start = cursor ? Number(cursor) : 0;
      const page = all.slice(start, start + limit);
      return { items: page, next: start + limit < all.length ? String(start + limit) : null };
    },
  };
}
function entryOfThread(th: ChatThreadSummary, nameOf: (id: string) => string): SummonEntry | null {
  const lastAt = th.lastMessage ? Date.parse(th.lastMessage.createdAt) : Date.parse(th.sortAt) || null;
  if (th.type === 'bati') return null; // the Bati chat is reached by tapping Bati, not from the pad
  const others = th.members.filter((m) => m.userId !== 'me');
  if (th.type === 'dm') {
    const o = others[0];
    if (!o) return null;
    return { id: o.userId, kind: 'friend', name: o.displayName ?? nameOf(o.userId) ?? '', fig: figOf(o.userId), unread: th.unread, lastAt };
  }
  return { id: th.id, kind: 'group', name: th.name ?? 'グループ', fig: 'group', members: others.slice(0, 3).map((m) => figOf(m.userId)), unread: th.unread, lastAt };
}

// ---- the carousel ---------------------------------------------------------------------------------------------------------------------------------
/** pos = the (float) index at the middle; vel in items / s; target = the index it is settling on (null while dragging / gliding) */
export type Carousel = { n: number; pos: number; vel: number; target: number | null; dragging: boolean };
export const carousel = (n: number, start = 0): Carousel => ({ n, pos: Math.min(Math.max(0, start), Math.max(0, n - 1)), vel: 0, target: null, dragging: false });
export const centreOf = (c: Carousel) => Math.max(0, Math.min(c.n - 1, Math.round(c.pos)));
/** SNAP: ease time (s) to the nearest item (owner: ~250 ms) */
export const SNAP_S = 0.25;
const clampPos = (c: Carousel, p: number) => Math.min(c.n - 1 + 0.35, Math.max(-0.35, p)); // a little rubber past the ends
export function dragStart(c: Carousel): Carousel { return { ...c, dragging: true, vel: 0, target: null }; }
/** the finger moved dItems (positive = the finger moved right = the row follows = the previous item comes to the middle, so pos goes DOWN) */
export function dragBy(c: Carousel, dItems: number): Carousel { return { ...c, pos: clampPos(c, c.pos - dItems) }; }
/** the finger let go at vel items / s (finger direction: positive = right); a fling carries on to a landing item, otherwise the nearest */
export function release(c: Carousel, vel: number): Carousel {
  const v = -vel; // the row's own direction
  const land = Math.round(c.pos + Math.max(-4, Math.min(4, v * 0.32)));
  return { ...c, dragging: false, vel: 0, target: Math.min(c.n - 1, Math.max(0, land)) };
}
export const goTo = (c: Carousel, i: number): Carousel => ({ ...c, dragging: false, vel: 0, target: Math.min(c.n - 1, Math.max(0, i)) });
export const goBy = (c: Carousel, d: number): Carousel => goTo(c, (c.target ?? centreOf(c)) + d);
/** one frame: an exponential ease to the target (about SNAP_S to settle) */
export function stepCarousel(c: Carousel, dt: number): Carousel {
  if (c.dragging) return c;
  const t = c.target ?? (Math.abs(c.pos - Math.round(c.pos)) > 1e-3 ? Math.round(c.pos) : null);
  if (t == null) return c.target == null ? c : { ...c, target: null };
  const k = 1 - Math.exp(-dt * (4.6 / SNAP_S) * 0.9);
  const pos = c.pos + (Math.min(c.n - 1, Math.max(0, t)) - c.pos) * k;
  return Math.abs(pos - t) < 0.003 ? { ...c, pos: t, target: null } : { ...c, pos, target: t };
}
export const settled = (c: Carousel) => !c.dragging && c.target == null && Math.abs(c.pos - Math.round(c.pos)) < 0.01;

// ---- the hologram slots (the shallow arc) -----------------------------------------------------------------------------------------------------------
/** at most this many holograms are alive (the middle one and two each side); light mode: 3 */
export const MAX_HOLO = 5;
export const maxHolo = (light: boolean) => (light ? 3 : MAX_HOLO);
export type HoloSlot = {
  /** sideways (avatar heights, on the pad's local x) and backwards (z, farther = negative) */
  x: number; z: number;
  /** the size as a fraction of the full figure (0.5-0.6 in the middle, 0.35-0.4 at the sides) */
  scale: number;
  alpha: number;
  /** a small turn toward the middle (rad): the side ones are tilted */
  tilt: number;
  /** 1 at the middle .. 0 */
  centre: number;
};
const sm = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
/** off = index - pos (0 = the middle); continuous so the swipe is smooth. Beyond 2.4 away: invisible. */
export function holoSlot(off: number): HoloSlot {
  const a = Math.abs(off), s = Math.sign(off) || 1;
  const centre = 1 - sm(a); // 1 in the middle, 0 from one step away
  const scale = 0.76 - 0.26 * sm(a) - 0.04 * sm(a - 1);
  const alpha = (1 - 0.3 * sm(a)) * (1 - sm((a - 1.3) / 1.1));
  const th = Math.min(a, 2.4) * 0.5;
  return { x: s * Math.sin(th) * 1.95, z: -(1 - Math.cos(th)) * 1.5, scale, alpha: Math.max(0, alpha), tilt: -s * Math.min(a, 1.5) * 0.28, centre };
}
/** which entries are alive for a carousel position: the nearest `max` within 2.4 of pos (entry indices, nearest first) */
export function aliveIndices(pos: number, n: number, max = MAX_HOLO): number[] {
  const out: number[] = [];
  const lo = Math.max(0, Math.floor(pos - 2.4)), hi = Math.min(n - 1, Math.ceil(pos + 2.4));
  for (let i = lo; i <= hi; i++) if (Math.abs(i - pos) <= 2.4) out.push(i);
  out.sort((p, q) => Math.abs(p - pos) - Math.abs(q - pos) || p - q);
  return out.slice(0, max);
}

// ---- the summon state machine ------------------------------------------------------------------------------------------------------------------------
/**
 *   closed -> open (tap / walk onto the pad) -> solidify (confirm: the hologram's tint fades, it grows, the others fold away; about 0.6 s)
 *     -> rising (the real friend rises out of the pad with the brush column + ring marks + dabs; about 0.8 s; the chat starts at its end) -> chat (the existing flow runs)
 *     -> sinking (the chat is left: the friend sinks back into the pad, the reverse effect; ~0.8 s) -> closed
 *   open -> closed (tap outside / the back button: the holograms sink into the pad)
 */
export type SummonPhase = 'closed' | 'open' | 'solidify' | 'closing' | 'hold' | 'rising' | 'chat' | 'sinking';
export type SummonEvent = { type: 'open' } | { type: 'close' } | { type: 'confirm' } | { type: 'solidified' } | { type: 'lidShut' } | { type: 'held' } | { type: 'risen' } | { type: 'leftChat' } | { type: 'sunk' };
/**
 * `shell` = the shell pads (5, 7, 8): the owner's sequence. confirm -> closing (the lid shuts once, the hologram sinks into the bowl) -> hold (a beat, a soft pulse of marks round
 * the seam) -> rising (the lid OPENS and the brush burst plays at the same moment, the real friend rises) -> chat. The other pads: confirm -> solidify -> rising.
 * Leaving: sinking (the friend sinks, the lid closes) -> closed (the lid opens slightly to idle).
 */
export function reduceSummon(p: SummonPhase, e: SummonEvent, shell = false): SummonPhase {
  switch (e.type) {
    case 'open': return p === 'closed' ? 'open' : p;
    case 'close': return p === 'open' ? 'closed' : p;
    case 'confirm': return p === 'open' ? (shell ? 'closing' : 'solidify') : p;
    case 'solidified': return p === 'solidify' ? 'rising' : p;
    case 'lidShut': return p === 'closing' ? 'hold' : p;
    case 'held': return p === 'hold' ? 'rising' : p;
    case 'risen': return p === 'rising' ? 'chat' : p;
    case 'leftChat': return p === 'chat' || p === 'rising' || p === 'solidify' || p === 'closing' || p === 'hold' ? 'sinking' : p;
    case 'sunk': return p === 'sinking' ? 'closed' : p;
  }
}
/** the picker is up (the player is stopped, the other friends freeze) */
export const holding = (p: SummonPhase) => p !== 'closed';
/** the carousel answers swipes (nothing else answers a tap while a summon is under way: no double taps) */
export const swipeable = (p: SummonPhase) => p === 'open';
export type SummonTimes = { solidify: number; closing: number; hold: number; rise: number; sink: number; open: number };
/** ~1.4 s (solidify 0.6 + rise 0.8); the shell: closing 0.4 + hold 0.15 + rise 0.8; light mode shorter and WITHOUT the shut (just the open); reduced effects: instant */
export function summonTimes(light: boolean, reduced: boolean, shell = false): SummonTimes {
  if (reduced) return { solidify: 0, closing: 0, hold: 0, rise: 0, sink: 0, open: 0 };
  if (light) return { solidify: shell ? 0 : 0.3, closing: 0, hold: 0, rise: 0.4, sink: 0.4, open: 0.25 };
  return { solidify: shell ? 0 : 0.6, closing: shell ? 0.4 : 0, hold: shell ? 0.15 : 0, rise: 0.8, sink: 0.8, open: 0.55 };
}
export const totalSummonS = (t: SummonTimes) => t.solidify + t.closing + t.hold + t.rise;
/** the shell pads: 5 (classic scallop, the default shell), 7 (conch / spiral hybrid), 8 (big cloud-edged clam with a crescent pearl) */
/** the shell's yaw (rad, about +y): turned so its bowl opening faces the lower left (the player's start) and its hinge / back angles toward the sofa, which is to the pad's left */
export const PAD_YAW = (25 * Math.PI) / 180;
export const padYaw = (v: PadVariant) => (v === 5 || v === 7 || v === 8 || v === 9 ? PAD_YAW : 0);
/** the pad's own brush burst (the Jupiter-style appear, tinted): the shell's rose / blush / cream / lavender, and how big and many at the opening and for the calmer column */
export const PAD_BURST = { palette: ['#f4a6ba', '#ffd2da', '#fff0c8', '#d6c6f4', '#f7b9a6'], open: { area: 1.0, count: 2.6 }, calm: { area: 0.7, count: 1.2 }, calmAt: 0.45, openLight: { area: 0.9, count: 1.4 } } as const;
export const isShell = (v: PadVariant) => v === 5 || v === 7 || v === 8 || v === 9;
/**
 * The shell lid's openness 0 (shut) .. 1 (open ~55 deg) for the phase and the progress through it (0..1) (pure, tested). `idle` is the slightly-open resting amount.
 */
export const LID_IDLE = 0.28;
export function lidAmount(p: SummonPhase, t: number, openK: number): number {
  const x = Math.min(1, Math.max(0, t)), e = x * x * (3 - 2 * x);
  switch (p) {
    case 'closed': return LID_IDLE; // idle (the pad eases it in from wherever it was)
    case 'open': return LID_IDLE + (1 - LID_IDLE) * openK;
    case 'solidify': return 1;
    case 'closing': return 1 - e;
    case 'hold': return 0;
    case 'rising': return Math.min(1, Math.max(0, t / 0.6)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, t / 0.6)));
    case 'chat': return 1;
    case 'sinking': { const y = Math.min(1, Math.max(0, (x - 0.35) / 0.5)); return 1 - y * y * (3 - 2 * y); }
  }
}

/**
 * Which things may be seen in each phase (pure, tested; SummonPad.tsx obeys it). The 2D hologram cards are visible only while the picker is up ('open'); on the shell pads they
 * may fade through the FIRST PART of 'closing' only while they sink fully inside the bowl (CARD_GONE of the way through the shut), and are gone before the lid is over them; in the
 * closed hold, the opening, the chat and the sink there are no cards (a Bati / group figure fades back in during the opening, a friend never has a card again: the real 3D friend rises).
 * The real friend is drawn only from the opening on.
 */
export const CARD_GONE = 0.45;
export type Visibility = { cards: boolean; friend: boolean };
/** the card alpha factor (0..1) for a phase and its progress 0..1 (closing / solidify progress): 1 while the picker is up, a quick fade through the first part of the shell's shut */
export function cardAlpha(phase: SummonPhase, shell: boolean, t: number): number {
  switch (phase) {
    case 'open': return 1;
    case 'solidify': return shell ? 0 : 1;
    case 'closing': { const x = Math.min(1, Math.max(0, t / CARD_GONE)); return 1 - x * x * (3 - 2 * x); }
    default: return 0;
  }
}
export function visibility(phase: SummonPhase, shell: boolean): Visibility {
  return { cards: phase === 'open' || (!shell && phase === 'solidify') || (shell && phase === 'closing'), friend: phase === 'rising' || phase === 'chat' || phase === 'sinking' };
}

/**
 * The pad owns the pointer / holds the hero while the picker or the summon sequence plays. Once the friend STANDS ('chat') or sinks away the world owns the hero again: the chat's
 * run-to-friend and glide must not be aborted by the pad (the R138 bug: isOpen() was `phase !== 'closed'`, so the auto-run aborted on its first frame and the chat never started).
 */
export const padBusy = (p: SummonPhase) => p === 'open' || p === 'solidify' || p === 'closing' || p === 'hold' || p === 'rising';

/**
 * The picker / summon camera looks at the shell FRONTALLY (owner 12/21): along the shell's facing direction (its front normal = PAD_YAW about +y), ~27 degrees down, so the lid, the bowl and the
 * hologram row are seen head-on. The follow camera's yaw (0) and pitch blend to these with the pad's open amount k (0..1; the 0.55 s open ease gives the 0.6-0.8 s dolly), so the path is smooth.
 * Everything (picker, summon sequence, the friend standing, the chat approach) shares the same focus; on close k returns to 0 and the normal follow camera is back.
 */
export const CAM_FOR_PAD = { yaw: PAD_YAW, pitch: (13 * Math.PI) / 180, focusBack: 0.1 };
/**
 * THE PICKER'S CLOSE-UP (owner 12/21, real iPad: the camera hung far above and behind the hero, the pad was small and the holograms tiny): the camera comes round to the FRONT of the shell
 * (CAM_FOR_PAD.yaw), a little above eye level (pitch 13 degrees), and close enough that the hologram row (its half width at this aspect + a margin) fills the screen's width and the
 * row with the shell fills `fillH` of its height. `lookY` = the height (avatar heights) the camera looks at: the middle of the row.
 * The hero stands at `padHeroSlot` (in front of the shell, a little to the left of the view line, facing it).
 */
export const PICK_CAM = { lookY: 0.55, up: 1.2, down: 0.45, marginW: 1.12, fillH: 0.6, minDist: 3.2, maxDist: 12, /** the hologram's own half width beyond its slot, heights */ holoHalfW: 0.4 } as const;
/** how wide the hologram row spreads (SummonPad.tsx spread: a narrow screen packs the row tighter) */
export const holoSpread = (aspect: number) => Math.min(1, Math.max(0.5, aspect / 1.35));
/** the camera's distance from the pad (avatar heights) that frames the holograms at this aspect and vertical fov (deg) */
export function padPickDist(aspect: number, fovV: number): number {
  const t = Math.tan((fovV * Math.PI) / 360);
  const halfW = (Math.abs(holoSlot(1).x) * holoSpread(aspect) + PICK_CAM.holoHalfW) * PICK_CAM.marginW;
  const byW = halfW / (t * aspect);
  const byH = (PICK_CAM.up + PICK_CAM.down) / (2 * t * PICK_CAM.fillH);
  return Math.min(PICK_CAM.maxDist, Math.max(PICK_CAM.minDist, byW, byH));
}
/** the hero's place while the picker is up: in front of the shell, a little to the left of the view line (so it never stands between the camera and the holograms) */
export const HERO_SLOT = { front: 1.55, left: 0.6 } as const;
export function padHeroSlot(yaw = PAD_YAW): { x: number; z: number } {
  const f = padFront(yaw);
  return { x: PAD.x + f.x * HERO_SLOT.front - f.z * HERO_SLOT.left, z: PAD.z + f.z * HERO_SLOT.front + f.x * HERO_SLOT.left };
}
/** the pad's front normal on the ground (unit, x / z) */
export const padFront = (yaw = PAD_YAW) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
/** the camera offset from its focus (unit direction scaled by dist) for the follow pitch0 blended with the pad's by k */
export function padCamOffset(k: number, pitch0: number, dist: number): { x: number; y: number; z: number } {
  const e = Math.min(1, Math.max(0, k)), yaw = CAM_FOR_PAD.yaw * e, pitch = pitch0 + (CAM_FOR_PAD.pitch - pitch0) * e;
  return { x: Math.sin(yaw) * Math.cos(pitch) * dist, y: Math.sin(pitch) * dist, z: Math.cos(yaw) * Math.cos(pitch) * dist };
}
/** the focus point at the full pad view (a little behind the shell along its axis so it sits low enough to leave the hologram row room) */
export const padFocus = () => { const f = padFront(); return { x: PAD.x - f.x * CAM_FOR_PAD.focusBack, z: PAD.z - f.z * CAM_FOR_PAD.focusBack }; };

/** the people hologram look: the default 'tint' (monochrome violet-blue, scanline bands) or `?holo=color` (flat colour cut-outs with a brush outline) */
export type HoloStyle = 'tint' | 'color';
export const holoFrom = (v: string | null | undefined): HoloStyle => (v === 'color' ? 'color' : 'tint');

/** the summoned friend steps off the shell to here for the chat (the two-shot stands on open ground): in front of the shell, just outside its collider (avatar heights) */
export const FRIEND_STEP = 0.8;
export function padFriendSpot(colliderR: number, yaw = PAD_YAW): { x: number; z: number } {
  const f = padFront(yaw), d = colliderR + FRIEND_STEP;
  return { x: PAD.x + f.x * d, z: PAD.z + f.z * d };
}
