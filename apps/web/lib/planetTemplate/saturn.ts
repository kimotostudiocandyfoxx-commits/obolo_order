import type { HomeWork } from '@obolo/shared';
import { clamp, HOME_MAX, nextWork, type Heard } from './layout';
import { makeBody, type Body, type FigureMotion, type FloorState } from './motion';
import { BATI_PAD, batiBox } from './viewport';
import { setsOn } from './setMode';

/** the pop's bubble (the prototype's .bub): at most 62% of the screen wide, its middle kept within 24%–76% of the screen */
export const BUBBLE = { maxW: 0.62, from: 0.24, to: 0.76, edge: 6 } as const;
/**
 * Where the middle of the pop's bubble goes (px): above the one speaking (`x`), kept within 24%–76% of the screen `W`
 * like the prototype — and a bubble too wide to stay whole there is pushed in just enough (never off the screen).
 */
export function bubbleX(x: number, w: number, W: number): number {
  const mid = Math.max(W * BUBBLE.from, Math.min(W * BUBBLE.to, x));
  const half = Math.min(w, W) / 2 + BUBBLE.edge;
  return Math.max(Math.min(half, W / 2), Math.min(Math.max(W - half, W / 2), mid));
}

/**
 * 04 土星 (handoff docs/handoff/planets-04-saturn.md; prototype design/home/template.html `startSim3D`, `play`,
 * `pileStart`): the exception to the common template's floating rows. The kororins stand on the record floor — the
 * record seen at a slant, an ellipse — and hop about on it with depth: far (up the screen) small, near big, the far ones
 * behind the near ones, a shadow under each, pushing each other apart. The pure numbers live here (saturn.test.ts).
 */

// --- §1 the record floor ------------------------------------------------------------------------------------------

/** the record on the home picture (fractions of the 9:16 picture; the prototype's REC) */
export const REC = { cx: 0.481, cy: 0.702, rx: 0.574, ry: 0.1885 } as const;
/** client 2026-12-08 (ホームの設計): the record on the repainted stage set (home-set saturn-p: a little higher, the DJ sofa in
 * front of its lower left) — the kororins hop on this one while the set is on screen (setMode.ts) */
export const REC_SET = { cx: 0.49, cy: 0.6, rx: 0.6, ry: 0.185 } as const;
/** the home's record now: the set's while the repainted home is on screen, else the old picture's */
export const homeRec = (): FloorRec => (setsOn() ? REC_SET : REC);
/** the floor's ellipse on a W×H screen (px). The picture covers the screen, centred (the template's .stage) */
export interface Floor {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  W: number;
  H: number;
  /** client 2026-12-06 (M7, H1): the kororins' size on this screen (bigger than the prototype's; an iPad ≈ 1.7×) */
  k?: number;
}
/** a kororin's scale on a W×H screen: a phone 1.38× the prototype's (audit 3: bigger on phones), an iPad more, a small Android still easy to tap */
export const kororinScale = (W: number, H: number): number =>
  // audit M3: a 1440p / ultrawide screen lets them grow further (3.4 × 1.12), so they are not tiny there
  W > H ? clamp(H / 390, 0.8, H >= 700 ? 3.4 : 1.8) * 1.12 : clamp(Math.min(W / 390, H / 844), 0.85, 1.8) * 1.38;
/**
 * client 2026-12-06 (H2): a phone turned sideways — the 9:16 picture covering a wide screen puts the record below the
 * screen (only two kororins showed). Sideways the floor is the screen's lower part instead, and the picture is moved so
 * the record's back half lies under it (the stage's `top`, saturnStageTop)
 */
export const SATURN_LAND_FLOOR = { cx: 0.5, cy: 0.68, rx: 0.43, ry: 0.27 } as const;
/** sideways: the record's back edge (picture y 0.5135) at 40% of the screen's height (the stage's top, px) */
export function saturnStageTop(W: number, H: number): number | null {
  if (W <= H) return null;
  const bh = 16 * Math.max(W / 9, H / 16);
  return H * 0.4 - (REC.cy - REC.ry) * bh;
}
/**
 * client 2026-12-06 (Saturn as good as Mars): upright on a tall phone the record took only the lower half and the
 * kororins bunched in its middle under an empty sky. The home picture is drawn a little closer there (up to 1.32× on a
 * 9:19.5 phone, none on an iPad), the record's middle at about 60% of the screen, still covering the whole screen.
 */
export const homeZoom = (W: number, H: number): number => (W > H || setsOn() ? 1 : clamp(H / W / 1.62, 1, 1.32));
/** the home picture's box on a W×H screen (px): its size and its top-left corner */
export function saturnHomeBox(W: number, H: number): { w: number; h: number; x0: number; y0: number } {
  const k = Math.max(W / 9, H / 16) * homeZoom(W, H);
  const w = 9 * k;
  const h = 16 * k;
  const top = saturnStageTop(W, H);
  if (top != null) return { w, h, x0: (W - w) / 2, y0: top };
  // the record's middle at 60% of the screen, the picture still covering it
  const y0 = clamp(H * 0.6 - homeRec().cy * h, H - h, 0);
  return { w, h, x0: (W - w) / 2, y0 };
}
/** a record floor on a 9:16 picture (fractions): the home's REC, or a plaza's landed scene (06) */
export type FloorRec = { cx: number; cy: number; rx: number; ry: number };
export function floorOf(W: number, H: number, rec: FloorRec = REC): Floor {
  // the home's record (REC stands for it): the set's while the repainted home is on screen
  if (rec === REC && !(W > H)) rec = homeRec();
  if (W > H && rec === REC) {
    const L = SATURN_LAND_FLOOR;
    return { cx: L.cx * W, cy: L.cy * H, rx: L.rx * W, ry: L.ry * H, W, H, k: kororinScale(W, H) };
  }
  if (rec === REC || rec === REC_SET) {
    const b = saturnHomeBox(W, H);
    return { cx: b.x0 + rec.cx * b.w, cy: b.y0 + rec.cy * b.h, rx: rec.rx * b.w, ry: rec.ry * b.h, W, H, k: kororinScale(W, H) };
  }
  const k = Math.max(W / 9, H / 16);
  const bw = 9 * k;
  const bh = 16 * k;
  const x0 = (W - bw) / 2;
  const y0 = (H - bh) / 2;
  return { cx: x0 + rec.cx * bw, cy: y0 + rec.cy * bh, rx: rec.rx * bw, ry: rec.ry * bh, W, H, k: 1 };
}
/**
 * the record floor of a person's マイレコード room (lib/player/planetRooms: the picture's box on the screen and the floor's
 * top, a fraction of its height): a wide, flat ellipse just under that top, kept on the screen
 */
export function roomFloorOf(box: { left: number; top: number; width: number; height: number }, floorTop: number, W: number, H: number): Floor {
  const ry = Math.min(clamp((0.95 - floorTop) * 0.42, 0.09, 0.17) * box.height, H * 0.3);
  const top = box.top + floorTop * box.height;
  const cy = Math.min(top + ry * 1.1, H * 0.88 - ry * 0.5);
  return { cx: W / 2, cy, rx: Math.min(box.width * 0.47, W * 0.48), ry, W, H, k: kororinScale(W, H) * (W > H ? 0.85 : 1.05) };
}

/** the size by depth: the back of the record (gz −1) 0.58×, the front (gz +1) 1.18× */
export const SCALE_FAR = 0.58;
export const SCALE_NEAR = 1.18;
export const depthScale = (gz: number) => SCALE_FAR + ((SCALE_NEAR - SCALE_FAR) * (clamp(gz, -1, 1) + 1)) / 2;
/** the floor is foreshortened a little more than the picture's ellipse (the prototype's 0.86) */
export const FLOOR_SQUEEZE = 0.86;

/** floor (gx, gz) and height h → the screen: x = cx + gx·rx, y = cy + gz·ry·0.86 − h·size */
export function toScreen(f: Floor, gx: number, gz: number, h: number): { x: number; y: number; s: number } {
  const s = depthScale(gz);
  return { x: f.cx + gx * f.rx, y: f.cy + gz * f.ry * FLOOR_SQUEEZE - h * s, s };
}
/** a screen point → the floor under it (kept on the record) */
export function toGround(f: Floor, x: number, y: number): { gx: number; gz: number } {
  return { gx: clamp((x - f.cx) / f.rx, -0.95, 0.95), gz: clamp((y - f.cy) / (f.ry * FLOOR_SQUEEZE), -0.92, 0.92) };
}

/** gravity (px/s²), the hop's upward speed (330…530 px/s), its speed along the floor (0.28…0.49 /s) */
export const GRAVITY = 1150;
export const HOP_UP = [330, 530] as const;
export const HOP_ALONG = [0.28, 0.49] as const;
/** a hop every 1…2.5 s (the prototype: 1 + 0…6 × 0.22 s) */
export const HOP_EVERY = [1, 2.32] as const;
/** further out than this, the next hop goes back toward the middle */
export const HOP_EDGE = 0.6;
/** they stay inside this much of the ellipse, and inside the screen's sides */
export const FLOOR_LIMIT = 0.9;
/** a kororin's radius at scale 1: 25 / 29 / 33 px (the prototype's R); the figure's box is drawn at RADIUS_BASE */
export const radiusOf = (i: number) => 25 + ((((i * 7) % 3) + 3) % 3) * 4;
export const RADIUS_BASE = 29;

/**
 * client 2026-12-06 (before R52): how high a hop goes on this screen. The hop speeds were tuned on an 844-px-tall phone;
 * a phone turned sideways (390 px) sent the kororins up to the top bar. The height a hop reaches follows the screen's
 * height (the speed by its square root), and `floorStep` never lets one rise into the top band (HOP_CEILING).
 */
export const hopScale = (f: Pick<Floor, 'H'>): number => clamp(f.H / 844, 0.42, 1.25);
/** the top band a hopping kororin never enters (the planet's bar, ▶, the マイ〇〇 pill), px under the screen's top */
export const HOP_CEILING = 76;

/** the hop the kororin `i` takes at its own time t (direction in radians, along speed, up speed, the wait to the next) */
export function hopOf(i: number, t: number, gx: number, gz: number): { dir: number; along: number; up: number; next: number } {
  const a = (((i * 97 + Math.floor(t * 7)) % 360) * Math.PI) / 180;
  const dir = Math.hypot(gx, gz) > HOP_EDGE ? Math.atan2(-gz, -gx) : a;
  const along = HOP_ALONG[0] + ((i * 13) % 4) * 0.07;
  const up = HOP_UP[0] + ((i * 37 + Math.floor(t * 3)) % 5) * 50;
  const next = HOP_EVERY[0] + ((i * 31 + Math.floor(t)) % 7) * 0.22;
  return { dir, along, up, next };
}

/** keep on the record (and inside the screen's sides): a kororin over the edge is put back and bounces off */
export function keepInside(st: FloorState, f: Floor): void {
  const d = Math.hypot(st.gx, st.gz);
  if (d > FLOOR_LIMIT) {
    st.gx *= FLOOR_LIMIT / d;
    st.gz *= FLOOR_LIMIT / d;
    st.vgx *= -0.4;
    st.vgz *= -0.4;
  }
  const sx = f.cx + st.gx * f.rx;
  // client 2026-12-06: the whole ball on the screen (its drawn half-width at this depth, not 0.6 R — one was cut at the edge)
  const half = st.R * depthScale(st.gz) * (f.k ?? 1);
  const lo = f.W * 0.03 + half;
  const hi = f.W * 0.97 - half;
  if (sx < lo) {
    st.gx = (lo - f.cx) / f.rx;
    st.vgx = Math.abs(st.vgx) * 0.4;
  }
  if (sx > hi) {
    st.gx = (hi - f.cx) / f.rx;
    st.vgx = -Math.abs(st.vgx) * 0.4;
  }
  // client 2026-12-07: never into the {bati} button's corner (bottom right) — put back left of it, bouncing off
  const B = batiBox(f.W, f.H);
  const sy = f.cy + st.gz * f.ry * FLOOR_SQUEEZE;
  const sx2 = f.cx + st.gx * f.rx;
  if (sy + half > B.t - BATI_PAD && sx2 + half > B.l - BATI_PAD) {
    st.gx = (B.l - BATI_PAD - half - f.cx) / f.rx;
    st.vgx = -Math.abs(st.vgx) * 0.4;
  }
}

/**
 * a beat of ▶'s club music (startSim3D's beatHop): every other kororin (by beat + its number) that is on the floor hops
 * now, the hop it would take at its own time; its next own hop is counted from here. Returns whether it hopped.
 */
export function beatHop(st: FloorState, i: number, t: number, beat: number): boolean {
  if (st.h > 0.5 || (beat + i) % 2 !== 0) return false;
  const hp = hopOf(i, t, st.gx, st.gz);
  st.h = 0;
  st.vgx = Math.cos(hp.dir) * hp.along;
  st.vgz = Math.sin(hp.dir) * hp.along * 0.8;
  st.vh = hp.up * Math.sqrt(st.hs ?? 1);
  st.wv -= 2.6;
  st.hopT = t + hp.next;
  return true;
}

/**
 * client 2026-12-07 (idea 2, Saturn): a tap on the floor near a kororin (or the mouse passing close) — it hops up and
 * a little away from the finger. `dx, dy`: from the finger to the kororin in px; only within `reach`, only one on the
 * floor (not one already in the air). Returns whether it hopped.
 */
export function nudge(st: FloorState, dx: number, dy: number, reach: number, soft = false): boolean {
  const d = Math.hypot(dx, dy);
  if (d > reach || st.h > 0.5) return false;
  const k = 1 - d / reach;
  const ux = d > 0 ? dx / d : 0;
  const uz = d > 0 ? dy / d : 0;
  st.vh = Math.max(st.vh, (soft ? 150 : 260) + (soft ? 110 : 230) * k);
  st.vgx = clamp(st.vgx + ux * (soft ? 0.18 : 0.42) * k, -1.2, 1.2);
  st.vgz = clamp(st.vgz + uz * (soft ? 0.14 : 0.32) * k, -1.2, 1.2);
  st.wv -= soft ? 1.4 : 2.6;
  return true;
}

/** one kororin's step on the floor (t: its own clock after this step) */
export function floorStep(st: FloorState, i: number, t: number, dt: number, f: Floor): void {
  st.hs = hopScale(f);
  if (st.h <= 0.5) {
    st.h = 0;
    if (st.hopT && t > st.hopT) {
      const hp = hopOf(i, t, st.gx, st.gz);
      st.vgx = Math.cos(hp.dir) * hp.along;
      st.vgz = Math.sin(hp.dir) * hp.along * 0.8;
      st.vh = hp.up * Math.sqrt(st.hs);
      st.wv -= 2.6;
      st.hopT = t + hp.next;
    } else if (!st.hopT) st.hopT = t + 0.4 + (i % 5) * 0.3;
    if (st.vh <= 0) {
      st.vgx *= 0.6;
      st.vgz *= 0.6;
    }
  }
  st.vh -= GRAVITY * dt;
  st.h += st.vh * dt;
  // never into the top band: the top of the ball (its drawn radius at this depth) stays under HOP_CEILING
  const s = depthScale(st.gz);
  const room = (f.cy + st.gz * f.ry * FLOOR_SQUEEZE - st.R * s * (f.k ?? 1) - HOP_CEILING) / s;
  if (st.h > room) {
    st.h = Math.max(0, room);
    if (st.vh > 0) st.vh = 0;
  }
  if (st.h < 0) {
    // landing squashes it (the spring brings it back)
    if (st.vh < -200) st.wv += Math.min(4, -st.vh / 300);
    st.h = 0;
    st.vh = 0;
  }
  st.gx += st.vgx * dt;
  st.gz += st.vgz * dt;
  keepInside(st, f);
}

/**
 * the floor is measured in screen size when they push (the near ones are bigger and take more room). Audit 3: 2.4 let a
 * near kororin stand on the lower half of one just behind it — where its name is — so depth counts about as the screen shows it (0.9)
 */
export const PUSH_DEPTH = 0.9;
/**
 * two kororins too close on the floor push each other apart (a dragged one does not move); only when at about the same
 * height (one hopping over another passes). Returns whether they touched.
 */
export function pushApart(p: FloorState, q: FloorState, f: Floor, pHeld = false, qHeld = false): boolean {
  if (pHeld && qHeld) return false;
  const sp = depthScale(p.gz);
  const sq = depthScale(q.gz);
  const dx = (q.gx - p.gx) * f.rx;
  const dz = (q.gz - p.gz) * f.ry * PUSH_DEPTH;
  const d = Math.hypot(dx, dz) || 1;
  const m = (p.R * sp + q.R * sq) * 0.95 * (f.k ?? 1);
  if (d >= m || Math.abs(p.h - q.h) >= (p.R + q.R) * 0.6) return false;
  const o = (m - d) / 2;
  const nx = dx / d;
  const nz = dz / d;
  if (!pHeld) {
    p.gx -= (nx * o) / f.rx;
    p.gz -= (nz * o) / (f.ry * PUSH_DEPTH);
  }
  if (!qHeld) {
    q.gx += (nx * o) / f.rx;
    q.gz += (nz * o) / (f.ry * PUSH_DEPTH);
  }
  return true;
}

/** the squash spring, one frame (stiff, damped; 6 small steps) */
export function springStep(st: FloorState, dt: number): void {
  for (let k = 0; k < 6; k++) {
    const h = dt / 6;
    st.wv += (-560 * st.ws - 4.4 * st.wv) * h;
    st.ws += st.wv * h;
  }
}

/** its shadow on the floor under it: smaller and fainter the higher it is (px) */
export function shadowOf(f: Floor, st: FloorState): { x: number; y: number; w: number; o: number } {
  const g = toScreen(f, st.gx, st.gz, 0);
  const w = st.R * 2 * g.s * (f.k ?? 1) * (1 - Math.min(0.5, st.h / 400));
  return { x: g.x - w / 2, y: g.y - w * 0.12, w, o: 0.45 * (1 - Math.min(0.7, st.h / 300)) };
}

/** near ones in front: the stacking by depth */
export const zOf = (gz: number) => 6 + Math.round((gz + 1) * 40);
const rowOf = (gz: number): 0 | 1 | 2 => (gz < -1 / 3 ? 0 : gz < 1 / 3 ? 1 : 2);

/** where it is drawn from its floor state (the figure's box is RADIUS_BASE; the ball sits 0.7 R above its spot) */
function place(b: Body, f: Floor): void {
  const st = b.floor!;
  const P = toScreen(f, st.gx, st.gz, st.h);
  const k = (st.R / RADIUS_BASE) * (f.k ?? 1);
  b.x = P.x;
  b.y = P.y - st.R * P.s * 0.7 * (f.k ?? 1);
  b.size = P.s * k;
  const s = clamp(st.ws, -0.16, 0.16) + (st.h < 1 ? Math.sin(b.t * 2.4 + b.i) * 0.02 : 0);
  b.qx = 1 + s;
  b.qy = 1 - s;
  b.z = zOf(st.gz);
  b.row = rowOf(st.gz);
  b.shadow = shadowOf(f, st);
}

/** a kororin coming in: somewhere on the record, falling from above (the prototype's init) */
export function floorStart(i: number, H: number): FloorState {
  return { gx: (((i * 61) % 100) / 100) * 1.2 - 0.6, gz: (((i * 37) % 100) / 100) * 1.4 - 0.7, h: H * 0.5 + ((i * 53) % 30) * 6, vh: 0, vgx: 0, vgz: 0, hopT: 0, ws: 0, wv: 0, R: radiusOf(i) };
}

/** let go after a drag: it flies along the floor the way it was thrown (the finger's speed, px/s) */
export function throwOf(f: Floor, vx: number, vy: number): { vgx: number; vgz: number; vh: number } {
  return { vgx: clamp(vx / f.rx, -1.6, 1.6), vgz: clamp((vy / (f.ry * FLOOR_SQUEEZE)) * 0.5, -1.6, 1.6), vh: Math.min(500, Math.hypot(vx, vy) * 0.35) };
}

/** 04 §1: eight kororins on the record floor (the rest wait and fall in from above as ones are popped) */
export const floorMotion: FigureMotion = floorMotionOn(REC);

/** kororins hopping on a record floor `rec` (the home's; 06: a plaza's landed scene, seven at most) */
export function floorMotionOn(rec: FloorRec, max: number = HOME_MAX): FigureMotion {
  return {
  kind: 'floor',
  max,
  slotRow: () => 1,
  slotSize: () => 1,
  spawn(_slot, n, W, H) {
    const b = makeBody({ i: n, floor: floorStart(n, H) });
    place(b, floorOf(W, H, rec));
    return b;
  },
  step(b, dt, W, H, pace = 1) {
    const st = b.floor;
    if (!st) return;
    const d = dt * pace;
    b.t += d;
    floorStep(st, b.i, b.t, d, floorOf(W, H, rec));
  },
  settle(bodies, dt, W, H) {
    const f = floorOf(W, H, rec);
    const live = bodies.filter((b) => b.floor);
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < live.length; i++)
        for (let j = i + 1; j < live.length; j++) {
          const p = live[i];
          const q = live[j];
          pushApart(p.floor!, q.floor!, f, p.drag, q.drag);
        }
    for (const b of live) {
      springStep(b.floor!, dt);
      if (b.drag) continue;
      place(b, f);
    }
  },
  drag(b, W, H) {
    const st = b.floor;
    if (!st) return;
    const f = floorOf(W, H, rec);
    const g = toGround(f, b.x, b.y + st.R * 0.3);
    st.gx = g.gx;
    st.gz = g.gz;
    st.h = 0;
    st.vh = 0;
    b.size = depthScale(st.gz) * (st.R / RADIUS_BASE) * (f.k ?? 1);
    b.z = 95;
    b.shadow = shadowOf(f, st);
  },
  beat(b, beat) {
    if (b.floor) beatHop(b.floor, b.i, b.t, beat);
  },
  drop(b, W, H) {
    const st = b.floor;
    if (!st) return;
    const f = floorOf(W, H, rec);
    const t = throwOf(f, b.vx, b.vy);
    st.vgx = t.vgx;
    st.vgz = t.vgz;
    st.vh = t.vh;
    st.wv += 4.5;
  },
};
}

/** the sunglasses (shown while the music plays): round 7 in 10, the others 3 (the prototype's shades) */
export type Shades = 'round' | 'way' | 'star' | 'heart';
export function shadesOf(i: number): Shades {
  const h = (((i * 7 + 3) % 10) + 10) % 10;
  return h < 7 ? 'round' : (['way', 'star', 'heart'] as const)[h - 7];
}
/** the name inside the ball, under the face: small, smaller for a long name (px at scale 1) */
export const nameFont = (name: string, R = RADIUS_BASE) => Math.max(6.5, Math.min(R * 0.34, (R * 1.4) / Math.max(1, [...name].length)));

// --- §1 tap: the kororin pops ---------------------------------------------------------------------------------------

/**
 * a popped kororin (client 2026-12-01): the pop's sound and the voice start inside the tap; the chibi is out at once and
 * stands still; its words are up a moment later and stay until the voice has ENDED (never cut by a timer — at least
 * `minTalkMs`); then the chibi fades where it is (`awayAfterMs`) and the pop is over (`doneAfterMs`). ms.
 */
export const POP = { burstMs: 160, bubbleMs: 120, minTalkMs: 2300, awayAfterMs: 250, doneAfterMs: 650 } as const;
/** a line with no voice of its own yet (words only): as long as it would take to read it aloud */
export const wordsMs = (text: string) => Math.max(POP.minTalkMs, [...text.replace(/[\s、。！？…「」]/g, '')].length * 170 + 600);
/** the play's drop point: you land on the record here (fractions of the screen; the prototype's NEEDLE) */
export const NEEDLE = { x: 0.6, y: 0.52 } as const;
/** the tonearm on the home picture (fractions of the 9:16 picture; the prototype's armdoor at 390×844): tap → your profile */
export const TONEARM = { x0: 0.582, y0: 0.505, x1: 0.902, y1: 0.465 } as const;
/** where the chibi goes when it has spoken (fractions of the screen: the record's label) */
export const RECORD_LABEL = { x: 0.47, y: 0.69 } as const;

// --- §2 ▶: the groove ------------------------------------------------------------------------------------------------

/**
 * The groove the kororins ride in the play view (the prototype's PATH, measured on the close-up of the record): an
 * ellipse around the label off to the right (fractions of the screen), from 262° (the back, top) round the left arc to
 * 72° (the front, bottom); a kororin pops at 152° and keeps riding while it talks. One ride takes 10.5 s.
 */
export const GROOVE = { cx: 1.02, cy: 0.455, rx: 0.8, ry: 0.32, a0: 262, a1: 72, pop: 152, dur: 10.5 } as const;
/** degrees per second along the groove */
/** the groove sideways (fractions of the screen; the same angles as GROOVE) */
export const GROOVE_LAND = { cx: 0.7, cy: 0.1, rx: 0.45, ry: 0.78 } as const;
export const GROOVE_SPEED =(GROOVE.a0 - GROOVE.a1) / GROOVE.dur;
/** ▶ → you fall onto the record (0.8 s) → the view turns → the grooves start */
export const DROP_MS = 800;
export const GROOVE_START_MS = 850;
/** the first three start partway along (so the first talks at about 2.3 s, M-R304), then one every 2.6 s */
export const GROOVE_HEAD = [22, 69, 116] as const;
export const GROOVE_EVERY_MS = 2600;
/** from the pop to the voice (the chibi is out first) */
export const VOICE_AFTER_POP_MS = 240;

/** a point on the groove: where (px) and how big (far small, near big) */
export function grooveAt(deg: number, W: number, H: number): { x: number; y: number; s: number } {
  const r = (deg * Math.PI) / 180;
  if (W > H) {
    // client 2026-12-06: sideways the upright groove ran down the left edge and off the screen — its own arc: in from
    // the top, round the left (the pop at about 30% across, 55% down, the words beside it) and out at the bottom right
    const G = GROOVE_LAND;
    const x = G.cx * W + G.rx * W * Math.cos(r);
    const y = G.cy * H + G.ry * H * Math.sin(r);
    return { x, y, s: (0.36 + 0.78 * clamp(y / H, 0, 1)) * clamp(H / 390, 0.85, 1.6) };
  }
  const x = GROOVE.cx * W + GROOVE.rx * W * Math.cos(r);
  const y = GROOVE.cy * H + GROOVE.ry * H * Math.sin(r);
  return { x, y, s: 0.3 + 1.35 * clamp(y / H, 0, 1) };
}

/** one kororin's ride: when it starts (ms after ▶) and from which angle */
export interface Ride {
  k: number;
  startMs: number;
  from: number;
}
export function grooveRides(n: number): Ride[] {
  return Array.from({ length: n }, (_, k) => grooveRide(k));
}
/** ride k (of as many as come: the cypher keeps flowing, client 2026-12-01) */
export function grooveRide(k: number): Ride {
  return k < GROOVE_HEAD.length ? { k, startMs: GROOVE_START_MS, from: GROOVE.pop + GROOVE_HEAD[k] } : { k, startMs: GROOVE_START_MS + (k - GROOVE_HEAD.length + 1) * GROOVE_EVERY_MS, from: GROOVE.a0 };
}
/** where a ride is at `ms` after ▶ (degrees; null: not on the record yet, or gone) */
export function rideAngle(r: Ride, ms: number): number | null {
  if (ms < r.startMs) return null;
  const a = r.from - (GROOVE_SPEED * (ms - r.startMs)) / 1000;
  return a < GROOVE.a1 ? null : a;
}
export const ridePopMs = (r: Ride) => r.startMs + ((r.from - GROOVE.pop) / GROOVE_SPEED) * 1000;
export const rideEndMs = (r: Ride) => r.startMs + ((r.from - GROOVE.a1) / GROOVE_SPEED) * 1000;
/** ▶ → the first voice (about 2.3 s, M-R304) */
export const firstVoiceMs = () => ridePopMs(grooveRides(1)[0]) + VOICE_AFTER_POP_MS;
/** ▶ → the last kororin has ridden off (then 「全部聞いたね」) */
export const grooveEndMs = (n: number) => (n ? Math.max(...grooveRides(n).map(rideEndMs)) : GROOVE_START_MS);

/** one kororin of the cypher: whose (an index into the people) and which of their lines */
export interface Rider<W> {
  p: number;
  w: W;
}
/** the cypher's kororins in the order they come: everyone's first line (in the people's order), then everyone's second … */
export function grooveOrder<W extends { id: string }>(people: readonly { works: readonly W[] }[]): Rider<W>[] {
  const out: Rider<W>[] = [];
  const most = Math.max(0, ...people.map((x) => x.works.length));
  for (let r = 0; r < most; r++) people.forEach((x, p) => x.works[r] && out.push({ p, w: x.works[r] }));
  return out;
}
/**
 * Client 2026-12-01: the cypher keeps flowing — the next to ride is the first not heard yet (on the floor or in the
 * groove) and not riding now; only when everything has been heard does it go round again (the one heard longest ago
 * that is not riding). null: nobody to send now (the unheard / all of them are on the record already).
 */
export function nextRider<W extends { id: string }>(order: readonly Rider<W>[], heard: Heard, riding: ReadonlySet<string>): number | null {
  const fresh = order.findIndex((x) => !heard.has(x.w.id) && !riding.has(x.w.id));
  if (fresh >= 0) return fresh;
  // the unheard ones left are all on the record now: nothing heard rides before they have spoken
  if (order.some((x) => !heard.has(x.w.id))) return null;
  let best: number | null = null;
  let t = Infinity;
  order.forEach((x, i) => {
    if (riding.has(x.w.id)) return;
    const h = heard.get(x.w.id) ?? -Infinity;
    if (h < t) {
      t = h;
      best = i;
    }
  });
  return best;
}

/** M-R386: the lead (the inviter on the first Saturn visit) rides first — the order's index of their next line (-1: not here) */
export function leadRider<W extends { id: string }>(order: readonly Rider<W>[], people: readonly { id: string; works: readonly W[] }[], lead: string, heard: Heard): number {
  const p = people.findIndex((x) => x.id === lead);
  if (p < 0) return -1;
  const w = nextWork(people[p].works, heard);
  return w ? order.findIndex((x) => x.p === p && x.w.id === w.id) : -1;
}

export const ALL_HEARD = '♪ 今日のコロリン、全部聞いたね！';

// --- §3 the profile: the 2D stage ---------------------------------------------------------------------------------

/** the stone ground (fraction of the height), the speakers' width (fraction of the width) */
export const STAGE = { floor: 0.7, speaker: 0.15 } as const;
/** how many past kororins pile up in the sample (yourself 18, a dachi 10–13) */
export const samplePileCount = (name: string, mine: boolean) => (mine ? 18 : 10 + ([...name].length % 4));

export interface PileBall {
  j: number;
  r: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  drag: boolean;
  isNew: boolean;
}
/** the walls (inside the speakers) and the ground (px) */
export function stageBox(W: number, H: number) {
  const sw = W * STAGE.speaker;
  return { L: sw * 0.9, R: W - sw * 0.9, F: H * STAGE.floor };
}
/** n past kororins (oldest first; the last is the newest, a little bigger, NEW) falling from above in turn */
export function pileStart(n: number, W: number, H: number): PileBall[] {
  const { L, R } = stageBox(W, H);
  return Array.from({ length: n }, (_, j) => {
    const isNew = j === n - 1;
    const r = 18 + ((j * 7) % 3) * 3 + (isNew ? 4 : 0);
    return { j, r, x: L + r + (((j * 61) % 100) / 100) * (R - L - 2 * r), y: -r - j * 46, vx: 0, vy: 0, drag: false, isNew };
  });
}
/** one frame of the pile: gravity, the ground, the walls, and the balls pushing (and knocking) each other */
export function pileStep(bs: PileBall[], dt: number, W: number, H: number): void {
  const { L, R, F } = stageBox(W, H);
  for (const b of bs) {
    if (b.drag) continue;
    b.vy += GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= 0.995;
    if (b.y + b.r > F) {
      b.y = F - b.r;
      b.vy = -b.vy * 0.3;
      b.vx *= 0.9;
      if (Math.abs(b.vy) < 30) b.vy = 0;
    }
    if (b.x - b.r < L) {
      b.x = L + b.r;
      b.vx = Math.abs(b.vx) * 0.5;
    }
    if (b.x + b.r > R) {
      b.x = R - b.r;
      b.vx = -Math.abs(b.vx) * 0.5;
    }
  }
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++) {
        const p = bs[i];
        const q = bs[j];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const m = p.r + q.r - 3;
        if (d >= m) continue;
        const o = (m - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        if (!p.drag) {
          p.x -= nx * o;
          p.y -= ny * o;
        }
        if (!q.drag) {
          q.x += nx * o;
          q.y += ny * o;
        }
        const rv = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (rv < 0) {
          const im = -rv * 0.6;
          if (!p.drag) {
            p.vx -= im * nx * 0.5;
            p.vy -= im * ny * 0.5;
          }
          if (!q.drag) {
            q.vx += im * nx * 0.5;
            q.vy += im * ny * 0.5;
          }
        }
      }
  // a pile pressing out never goes through the ground or the speakers
  for (const b of bs) {
    if (b.drag) continue;
    b.x = clamp(b.x, L + b.r, R - b.r);
    b.y = Math.min(b.y, F - b.r);
  }
}

/** the sample's past words (the prototype's PLINES) */
const PAST_LINES = ['明日もがんばるZE', 'うまいラーメン見つけた', 'ねむい…でも楽しい', '新曲できたかも', '空がきれいだった', '月がでかい', 'バイト終わった〜', '推しが尊い', '今日はカレー', '雨の音すき', 'テスト終わった！', '夜ふかし中', '海いきたい', '新しい靴買った', 'ねこに会えた', '朝焼けやばい'];
/** the sample's past kororins of one person (newest first, like the API) */
export function samplePast(person: { id: string; name: string; mine?: boolean }, now = Date.now()): HomeWork[] {
  const n = samplePileCount(person.name, !!person.mine);
  return Array.from({ length: n }, (_, j) => ({
    id: `saturn-past-${person.id}-${j}`,
    kind: 'saturn_post' as const,
    author: { id: person.id, name: person.name },
    rel: person.mine ? ('own' as const) : ('dachi' as const),
    text: PAST_LINES[(j + [...person.name].length) % PAST_LINES.length],
    url: null,
    flownAt: new Date(now - (j + 1) * 20 * 3600_000).toISOString(),
    demo: true,
  }));
}
