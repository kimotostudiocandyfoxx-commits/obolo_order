/**
 * Planet minis, round 2 (client 2026-12-14: "polish it — close to each planet's current home mini, a simple chibi face,
 * every planet"). Each planet's mini body is painted once to match the home mini it replaces (design/style-ac/rig/minis2),
 * cut into a few rigid parts and packed into ONE atlas per planet. Everything personal costs nothing per member:
 *   - the robe's painted red → the member's colour, the painted skin (blank face, hands) → the member's skin (shader);
 *   - the chosen ears (fox, cat, rabbit, bear, the tiny hamster) from a shared ear atlas;
 *   - a simple chibi face drawn in code from a few numbers measured once from the member's ② face (chibiSpec, ¥0):
 *     skin, eye colour / size / spacing, brows, glasses, freckles, a mole, a beard, the fringe peeking from the hood;
 *     sunglasses or a fox mask baked into the same face cell.
 * Drawing: every part of every mini on screen is one instance of a unit quad — ONE instanced draw call for a whole home
 * (three textures: the planet atlas, the face atlas, the ear atlas). Parts are rigid (rotate / scale / move on a few
 * bones); at home size that reads as well as a deforming mesh and costs a fraction.
 */

export type MiniPlanet = 'jupiter' | 'mars' | 'saturn' | 'mercury' | 'venus' | 'uranus' | 'neptune' | 'pluto';
export const MINI_PLANETS: MiniPlanet[] = ['jupiter', 'mars', 'saturn', 'mercury', 'venus', 'uranus', 'neptune', 'pluto'];
export type EarKind = 'fox' | 'cat' | 'rabbit' | 'bear' | 'hamster';
export const EAR_KINDS: EarKind[] = ['fox', 'cat', 'rabbit', 'bear', 'hamster'];
export type FaceState = 'open' | 'blink' | 'happy' | 'talk';
export const FACE_STATES: FaceState[] = ['open', 'blink', 'happy', 'talk'];

/** a part in the planet atlas: its rectangle in the atlas and where it sits in the def (def px) */
export interface Part2 {
  id: string;
  /** atlas rect [x, y, w, h] (atlas px) */
  uv: [number, number, number, number];
  /** placement in the def [x, y, w, h] (def px) */
  at: [number, number, number, number];
  bone: string;
  z: number;
  /** 0 as painted, 1 robe → member colour (+ skin), 2 the kororin ball washed in the colour, 3 faint glass / bubble */
  mode: 0 | 1 | 2 | 3;
  alpha?: number;
}
export interface Bone2 {
  id: string;
  parent?: string;
  /** pivot (def px) */
  x: number;
  y: number;
}
export interface MiniDef2 {
  planet: MiniPlanet;
  kind: 'butterfly' | 'mufo' | 'kororin' | 'sit' | 'stand' | 'balloon' | 'bubble' | 'boat' | 'desk';
  atlas: string;
  aw: number;
  ah: number;
  w: number;
  h: number;
  /** the figure's bottom centre (def px): placed on the mini's (x, y) */
  ground: [number, number];
  /** the figure's height (def px): scaled to the mini's height */
  height: number;
  bones: Bone2[];
  parts: Part2[];
  /** the face window (def px, on the head bone) and its z */
  face: { x: number; y: number; rx: number; ry: number; z: number; bone: string; kororin?: boolean };
  /** the ears' base points (def px), the fox ear height (def px), z (behind the hood: below the head) */
  ears: { l: [number, number]; r: [number, number]; size: number; z: number; tilt: number; bone: string };
}

/** a few numbers measured once from the member's ② face (tools: design/style-ac/rig/tools/minis2.py chibiSpec) */
export interface ChibiSpec {
  skin: [number, number, number];
  /** iris colour, the eyes' size (0.8..1.25, 1 = average) and spacing (0.9..1.1) */
  eye: [number, number, number];
  eyeSize: number;
  eyeGap: number;
  /** brows: colour, thickness (0.6..1.6), tilt (-1 down at the outside .. 1 up) */
  brow: [number, number, number];
  browW: number;
  browTilt: number;
  /** the fringe under the hood (hair colour), null when none shows */
  hair: [number, number, number] | null;
  glasses: null | { col: [number, number, number]; shape: 'round' | 'square'; thick: number };
  freckles: boolean;
  /** a mole: position relative to the face centre in face radii (x right, y down) */
  mole: [number, number] | null;
  beard: null | { col: [number, number, number]; full: boolean };
}

export interface Member2 {
  id: string;
  colour: [number, number, number];
  ears: EarKind;
  acc: 'none' | 'sun' | 'mask';
  spec: ChibiSpec;
}
export interface Mini2 {
  member: Member2;
  /** bottom centre on the canvas (CSS px) and on-screen height */
  x: number;
  y: number;
  height: number;
  seed: number;
  tapAt?: number;
  flip?: boolean;
}

export interface EarAtlas {
  src: string;
  aw: number;
  ah: number;
  /** per kind: left / right ear rects [x, y, w, h], each ear's height relative to the fox's (hamster: tiny) */
  kinds: Record<EarKind, { l: [number, number, number, number]; r: [number, number, number, number]; scale: number }>;
}

type Xf = { rot?: number; sx?: number; sy?: number; dx?: number; dy?: number };
export interface Frame2 {
  bones: Record<string, Xf>;
  face: FaceState;
  earL: number;
  earR: number;
  lift: number;
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));
const pulse = (u: number, len: number) => (u > 0 && u < len ? Math.sin((u / len) * Math.PI) : 0);

/** blinks: every 3–5 s, sometimes a double blink */
export function blinkOn(t: number, seed: number): boolean {
  const period = 3.3 + (seed % 7) * 0.29;
  const k = (t + seed * 1.37) % period;
  return k < 0.13 || (seed % 3 === 0 && k > 0.28 && k < 0.4);
}

/**
 * each mini's motion — calm, seeded so a crowd never moves in step; `tap` = seconds since a tap (or -1).
 * Rigid parts: the body sways and breathes, the head tilts, props move on their own bones.
 */
export function frame2(kind: MiniDef2['kind'], t: number, seed: number, tap: number): Frame2 {
  const s = seed * 0.73;
  const b: Record<string, Xf> = {};
  const tw = (k: number) => pulse((t + seed * 0.9 + k * 1.7) % (4.1 + (seed % 5) * 0.45 + k * 1.3), 0.24);
  const tapK = tap >= 0 ? pulse(tap, 0.7) : 0;
  const happy = tap >= 0 && tap < 1.6;
  const breath = Math.sin((t + s) * 1.7);
  const f: Frame2 = { bones: b, face: happy ? 'happy' : blinkOn(t, seed) ? 'blink' : 'open', earL: -0.05 * Math.sin((t + s) * 1.4) - 0.25 * tw(0) - 0.35 * tapK, earR: 0.05 * Math.sin((t + s) * 1.4 + 0.5) + 0.25 * tw(1) + 0.35 * tapK, lift: 0 };
  b.body = { sy: 1 + 0.012 * breath, rot: 0.02 * Math.sin((t + s) * 1.1) };
  b.head = { rot: 0.05 * Math.sin((t + s) * 0.9) + 0.1 * tapK, dy: -0.6 * breath };
  const hop = (len = 0.55, h = 30) => (tap >= 0 && tap < len ? h * Math.sin((tap / len) * Math.PI) : 0);
  if (kind === 'butterfly') {
    // three wing beats, then a glide with the wings open (the home's rhythm); a tap: a flurry and a hop
    const cyc = 3.4 + (seed % 4) * 0.3;
    const u = (t + s) % cyc;
    const beat = u < 1.05 ? Math.abs(Math.sin((u / 0.35) * Math.PI)) : 0.1 + 0.05 * Math.sin(t * 2.1 + s);
    const fl = tap >= 0 && tap < 0.9 ? Math.abs(Math.sin(tap * 22)) : 0;
    const k = Math.max(beat, fl);
    b.wing_l = { sx: 1 - 0.55 * k };
    b.wing_r = { sx: 1 - 0.55 * k };
    f.lift = 8 + 6 * Math.sin((t + s) * 2.1) + 3 * beat + hop(0.9, 34);
    b.root = { rot: 0.04 * Math.sin((t + s) * 1.3) };
  } else if (kind === 'mufo' || kind === 'boat') {
    // the saucer / the jellyfish boat bobs and rocks; the rider sways in it
    f.lift = 5 + 5 * Math.sin((t + s) * 1.6) + hop(0.6, 22);
    b.root = { rot: 0.045 * Math.sin((t + s) * 1.1) };
    b.body = { rot: -0.03 * Math.sin((t + s) * 1.1 + 0.4), dy: -1.2 * breath + (tapK ? -8 * tapK : 0) };
    b.tent = { sx: 1 + 0.04 * Math.sin((t + s) * 2.3), sy: 1 + 0.05 * Math.sin((t + s) * 1.9 + 1) };
  } else if (kind === 'kororin') {
    // hops now and then with a squash on landing, rolls a little; a tap: a big hop
    const cyc = 2.6 + (seed % 5) * 0.35;
    const u = (t + s) % cyc;
    const h = u < 0.5 ? Math.sin((u / 0.5) * Math.PI) : 0;
    const land = pulse(u - 0.5, 0.16);
    const big = tap >= 0 && tap < 0.75 ? Math.sin((tap / 0.75) * Math.PI) : 0;
    const bigLand = tap >= 0 ? pulse(tap - 0.75, 0.18) : 0;
    f.lift = 14 * h + 46 * big;
    const sq = 0.08 * Math.max(land, bigLand * 1.3) - 0.04 * Math.max(h, big);
    b.root = { rot: 0.07 * Math.sin((t + s) * 1.2), sx: 1 + sq, sy: 1 - sq };
    b.body = {};
    b.head = {};
  } else if (kind === 'balloon') {
    // the balloons pull gently upward and sway on their strings; the figure bobs on tiptoe
    b.balloons = { rot: 0.07 * Math.sin((t + s) * 0.9) + 0.03 * Math.sin((t + s) * 2.3), dy: -2 * Math.sin((t + s) * 1.3) };
    f.lift = 2.5 + 2.5 * Math.sin((t + s) * 1.3) + hop(0.7, 26);
  } else if (kind === 'bubble') {
    // the bubble floats and breathes (its rim wobbles a touch); the figure inside sways with it
    f.lift = 6 + 6 * Math.sin((t + s) * 1.2) + hop(0.7, 20);
    b.bubble = { sx: 1 + 0.018 * Math.sin((t + s) * 2.6), sy: 1 + 0.018 * Math.sin((t + s) * 2.6 + 1.6) };
    b.root = { rot: 0.03 * Math.sin((t + s) * 0.8) };
  } else if (kind === 'desk') {
    // the DJ nods to a beat; the cloud breathes
    const beat = (t * 1.9 + seed * 0.37) % 1;
    b.head = { rot: 0.05 * Math.sin((t + s) * 0.9) + 0.1 * tapK, dy: 3 * Math.abs(Math.sin(beat * Math.PI)) };
    b.body = { dy: 1.5 * Math.abs(Math.sin(beat * Math.PI)), rot: 0.02 * Math.sin(t * 1.9 * Math.PI) };
    b.cloud = { sx: 1 + 0.015 * Math.sin((t + s) * 1.3), sy: 1 + 0.02 * Math.sin((t + s) * 1.1) };
    f.lift = hop(0.6, 14);
  } else if (kind === 'sit') {
    // sitting on the open book: the pages lift a little, the figure breathes and turns its head
    b.book = { sy: 1 + 0.01 * Math.sin((t + s) * 1.5) };
    f.lift = hop(0.6, 18);
  } else {
    f.lift = hop(0.6, 24);
  }
  if (tapK && kind !== 'kororin') b.head = { ...b.head, rot: (b.head?.rot ?? 0) + 0.08 * Math.sin(tap * 9) };
  return f;
}

// ---------------------------------------------------------------- the chibi face, drawn in code (one cell per state)

const css = (c: readonly number[], a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mixc = (a: readonly number[], b: readonly number[], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/**
 * One face cell (S×S, transparent): only the features — the painted blank face underneath already carries the member's
 * skin (shader). Soft, painterly marks: big round eyes with two highlights, short brows, a tiny nose, a small mouth,
 * blush; the member's cues on top (glasses, freckles, a mole, a beard, the fringe), then the chosen extra.
 * `rx`, `ry`: the face window's radii in the cell's px (the face fills the window).
 */
export function drawChibiFace(g: CanvasRenderingContext2D, S: number, spec: ChibiSpec, state: FaceState, acc: Member2['acc'], kororin = false, win: [number, number] = [1, 1]) {
  const cx = S / 2;
  const cy = S / 2;
  // R: the face window's larger radius; the window itself is an ellipse wx·R × wy·R (features are fitted inside it)
  const R0 = S * 0.46;
  const [wx, wy] = win;
  const R = R0 * Math.min(wx, wy) * (kororin ? 1 : 1.06);
  const clipWin = () => {
    g.beginPath();
    g.ellipse(cx, cy, R0 * wx, R0 * wy, 0, 0, Math.PI * 2);
    g.clip();
  };
  const dark = mixc(spec.eye, [20, 12, 10], 0.55);
  const line = mixc(spec.skin, [40, 20, 16], 0.78);
  const ey = cy + R * (kororin ? -0.02 : 0.02);
  const gap = R * (kororin ? 0.5 : 0.43) * spec.eyeGap;
  const er = R * (kororin ? 0.2 : 0.2) * spec.eyeSize;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // the fringe under the hood rim (hair colour): soft locks across the window's top, clipped to the window
  if (spec.hair && !kororin) {
    const hc = spec.hair;
    g.save();
    clipWin();
    const top = cy - R0 * wy;
    for (let i = -4; i <= 4; i++) {
      const x = cx + i * R0 * wx * 0.22;
      const len = R0 * wy * (0.5 - Math.abs(i) * 0.035);
      g.fillStyle = css(mixc(hc, [0, 0, 0], (i + 4) % 2 ? 0.14 : 0));
      g.beginPath();
      g.moveTo(x - R * 0.17, top - 2);
      g.quadraticCurveTo(x - R * 0.04, top + len * 0.75, x + R * 0.03, top + len);
      g.quadraticCurveTo(x + R * 0.08, top + len * 0.5, x + R * 0.17, top - 2);
      g.closePath();
      g.fill();
    }
    g.restore();
  }
  // blush
  for (const sx of [-1, 1]) {
    const bx = cx + sx * R * (kororin ? 0.62 : 0.58);
    const by = ey + R * (kororin ? 0.3 : 0.36);
    const gr = g.createRadialGradient(bx, by, 0, bx, by, R * 0.22);
    gr.addColorStop(0, `rgba(240,110,110,${kororin ? 0.6 : 0.34})`);
    gr.addColorStop(1, 'rgba(240,110,110,0)');
    g.fillStyle = gr;
    g.fillRect(bx - R * 0.3, by - R * 0.3, R * 0.6, R * 0.6);
  }
  // freckles: a few soft dots across the cheeks and nose
  if (spec.freckles && !kororin) {
    const pts: [number, number][] = [[-0.55, 0.3], [-0.42, 0.38], [-0.62, 0.42], [-0.35, 0.28], [0.55, 0.3], [0.42, 0.38], [0.62, 0.42], [0.35, 0.28], [-0.12, 0.32], [0.12, 0.32]];
    g.fillStyle = css(mixc(spec.skin, [110, 50, 30], 0.6), 0.75);
    for (const [px, py] of pts) {
      g.beginPath();
      g.arc(cx + px * R, ey + py * R, R * 0.028, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (spec.mole && !kororin) {
    g.fillStyle = css(mixc(spec.skin, [40, 20, 15], 0.85));
    g.beginPath();
    g.arc(cx + spec.mole[0] * R, cy + spec.mole[1] * R, R * 0.035, 0, Math.PI * 2);
    g.fill();
  }
  // the beard: a soft shape round the chin and the upper lip
  if (spec.beard && !kororin) {
    g.save();
    clipWin();
    const bc = spec.beard.col;
    g.fillStyle = css(bc, 0.92);
    g.beginPath();
    const my = cy + R * 0.54;
    g.moveTo(cx - R * 0.3, my - R * 0.02);
    g.quadraticCurveTo(cx, my - R * 0.17, cx + R * 0.3, my - R * 0.02);
    g.quadraticCurveTo(cx + R * 0.15, my - R * 0.06, cx, my - R * 0.04);
    g.quadraticCurveTo(cx - R * 0.15, my - R * 0.06, cx - R * 0.3, my - R * 0.02);
    g.fill();
    if (spec.beard.full) {
      g.beginPath();
      g.moveTo(cx - R * 0.62, cy + R * 0.38);
      g.quadraticCurveTo(cx - R * 0.5, cy + R * 1.02, cx, cy + R * 1.04);
      g.quadraticCurveTo(cx + R * 0.5, cy + R * 1.02, cx + R * 0.62, cy + R * 0.38);
      g.quadraticCurveTo(cx + R * 0.4, cy + R * 0.82, cx, cy + R * 0.84);
      g.quadraticCurveTo(cx - R * 0.4, cy + R * 0.82, cx - R * 0.62, cy + R * 0.38);
      g.fill();
    }
    g.restore();
  }
  // brows
  if (!kororin) {
    for (const sx of [-1, 1]) {
      const bx = cx + sx * gap;
      const by = ey - er * 1.55 - (state === 'happy' ? R * 0.04 : 0);
      const half = er * 0.95;
      const tilt = spec.browTilt * er * 0.28;
      g.strokeStyle = css(spec.brow, 0.92);
      g.lineWidth = R * 0.045 * spec.browW;
      g.beginPath();
      g.moveTo(bx - sx * half * 0.85, by + R * 0.01);
      g.quadraticCurveTo(bx, by - er * 0.2, bx + sx * half, by - tilt);
      g.stroke();
    }
  }
  // eyes
  for (const sx of [-1, 1]) {
    const ex = cx + sx * gap;
    if (state === 'blink' || state === 'happy') {
      g.strokeStyle = css(dark);
      g.lineWidth = R * 0.05;
      g.beginPath();
      if (state === 'happy') g.arc(ex, ey + er * 0.25, er * 0.75, Math.PI * 1.15, Math.PI * 1.85);
      else g.arc(ex, ey - er * 0.35, er * 0.85, Math.PI * 0.2, Math.PI * 0.8);
      g.stroke();
      continue;
    }
    // the eye: a dark rim, the iris in the member's colour, a darker pupil, two white glints
    const ry = er * (kororin ? 1.05 : 1.15);
    g.fillStyle = css(dark);
    g.beginPath();
    g.ellipse(ex, ey, er, ry, 0, 0, Math.PI * 2);
    g.fill();
    const gr = g.createLinearGradient(ex, ey - ry, ex, ey + ry);
    gr.addColorStop(0, css(mixc(spec.eye, [10, 6, 6], 0.45)));
    gr.addColorStop(1, css(mixc(spec.eye, [255, 230, 200], 0.25)));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(ex, ey + ry * 0.06, er * 0.8, ry * 0.82, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = css(mixc(dark, [0, 0, 0], 0.4));
    g.beginPath();
    g.ellipse(ex, ey + ry * 0.05, er * 0.36, ry * 0.4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath();
    g.ellipse(ex - er * 0.3, ey - ry * 0.38, er * 0.28, ry * 0.24, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(ex + er * 0.32, ey + ry * 0.35, er * 0.12, 0, Math.PI * 2);
    g.fill();
    if (!kororin) {
      // a short upper lash line
      g.strokeStyle = css(dark);
      g.lineWidth = R * 0.03;
      g.beginPath();
      g.arc(ex, ey + ry * 0.12, er * 1.05, Math.PI * 1.12, Math.PI * 1.88);
      g.stroke();
    }
  }
  // nose
  if (!kororin) {
    g.strokeStyle = css(line, 0.55);
    g.lineWidth = R * 0.03;
    g.beginPath();
    g.moveTo(cx - R * 0.03, cy + R * 0.38);
    g.quadraticCurveTo(cx + R * 0.02, cy + R * 0.42, cx + R * 0.04, cy + R * 0.38);
    g.stroke();
  }
  // mouth
  const my = kororin ? ey + R * 0.32 : cy + R * 0.52;
  g.strokeStyle = css(kororin ? [30, 18, 20] : mixc(line, [150, 40, 50], 0.35));
  g.fillStyle = css([150, 52, 58]);
  g.lineWidth = R * (kororin ? 0.05 : 0.04);
  if (state === 'talk' || state === 'happy') {
    g.beginPath();
    g.moveTo(cx - R * 0.12, my - R * 0.02);
    g.quadraticCurveTo(cx, my + R * (state === 'happy' ? 0.2 : 0.14), cx + R * 0.12, my - R * 0.02);
    g.closePath();
    g.fill();
    g.stroke();
  } else if (kororin) {
    g.beginPath();
    g.arc(cx - R * 0.07, my - R * 0.02, R * 0.07, 0.1 * Math.PI, 0.95 * Math.PI);
    g.arc(cx + R * 0.07, my - R * 0.02, R * 0.07, 0.05 * Math.PI, 0.9 * Math.PI);
    g.stroke();
  } else {
    g.beginPath();
    g.moveTo(cx - R * 0.1, my);
    g.quadraticCurveTo(cx, my + R * 0.07, cx + R * 0.1, my);
    g.stroke();
  }
  // the member's glasses
  if (spec.glasses && acc === 'none') {
    const gc = spec.glasses;
    g.strokeStyle = css(gc.col);
    g.lineWidth = R * 0.03 * gc.thick;
    for (const sx of [-1, 1]) {
      const ex = cx + sx * gap;
      g.beginPath();
      const gk = kororin ? 0.82 : 1;
      if (gc.shape === 'round') g.ellipse(ex, ey, er * 1.55 * gk, er * 1.45 * gk, 0, 0, Math.PI * 2);
      else g.roundRect(ex - er * 1.6 * gk, ey - er * 1.25 * gk, er * 3.2 * gk, er * 2.5 * gk, er * 0.5);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(cx - gap + er * 1.5, ey - er * 0.3);
    g.quadraticCurveTo(cx, ey - er * 0.7, cx + gap - er * 1.5, ey - er * 0.3);
    g.stroke();
  }
  if (acc === 'sun') {
    for (const sx of [-1, 1]) {
      const ex = cx + sx * gap;
      const gr = g.createRadialGradient(ex - er * 0.4, ey - er * 0.4, er * 0.2, ex, ey, er * 1.7);
      gr.addColorStop(0, '#3e3954');
      gr.addColorStop(1, '#100e18');
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(ex, ey, er * 1.6, er * 1.42, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,240,220,0.55)';
      g.lineWidth = R * 0.025;
      g.beginPath();
      g.arc(ex - er * 0.2, ey - er * 0.15, er * 0.9, Math.PI * 1.1, Math.PI * 1.45);
      g.stroke();
    }
    g.strokeStyle = '#231a14';
    g.lineWidth = R * 0.035;
    g.beginPath();
    g.moveTo(cx - gap + er * 1.5, ey - er * 0.35);
    g.quadraticCurveTo(cx, ey - er * 0.75, cx + gap - er * 1.5, ey - er * 0.35);
    g.stroke();
  } else if (acc === 'mask') {
    // a small white fox half-mask with red marks over the eyes (the mouth stays free); on a kororin a smaller band
    if (kororin) {
      g.save();
      g.translate(cx, ey);
      g.scale(0.72, 0.62);
      g.translate(-cx, -ey);
    }
    g.fillStyle = '#f6efe4';
    g.strokeStyle = '#6b4a3a';
    g.lineWidth = R * 0.02;
    g.beginPath();
    g.moveTo(cx - R * 0.86, ey - er * 1.9);
    g.quadraticCurveTo(cx, ey - er * 2.6, cx + R * 0.86, ey - er * 1.9);
    g.quadraticCurveTo(cx + R * 0.82, ey + er * 1.4, cx + R * 0.2, ey + er * 1.9);
    g.quadraticCurveTo(cx, ey + er * 2.6, cx - R * 0.2, ey + er * 1.9);
    g.quadraticCurveTo(cx - R * 0.82, ey + er * 1.4, cx - R * 0.86, ey - er * 1.9);
    g.fill();
    g.stroke();
    for (const sx of [-1, 1]) {
      const ex = cx + sx * gap;
      g.fillStyle = '#1b1414';
      g.beginPath();
      g.ellipse(ex, ey, er * 0.75, er * 0.38, sx * 0.25, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#c8322e';
      g.lineWidth = R * 0.04;
      g.beginPath();
      g.moveTo(ex - sx * er * 0.9, ey - er * 0.9);
      g.quadraticCurveTo(ex + sx * er * 0.2, ey - er * 1.5, ex + sx * er * 1.3, ey - er * 0.8);
      g.stroke();
    }
    if (kororin) g.restore();
  }
}

/** the face atlas: one row of FACE_STATES cells per member (cells of S px) */
export function faceAtlas(members: readonly Member2[], S: number, kororin: boolean, win: [number, number] = [1, 1]): { canvas: HTMLCanvasElement; index: Map<string, number> } {
  const c = document.createElement('canvas');
  c.width = S * FACE_STATES.length;
  c.height = S * Math.max(1, members.length);
  const g = c.getContext('2d')!;
  const index = new Map<string, number>();
  members.forEach((m, row) => {
    index.set(m.id, row);
    FACE_STATES.forEach((st, col) => {
      g.save();
      g.translate(col * S, row * S);
      g.beginPath();
      g.rect(0, 0, S, S);
      g.clip();
      drawChibiFace(g, S, m.spec, st, m.acc, kororin, win);
      g.restore();
    });
  });
  return { canvas: c, index };
}

// ---------------------------------------------------------------- the batched renderer

const VS = `#version 300 es
layout(location=0) in vec2 a_q;
layout(location=1) in vec3 i_m0; layout(location=2) in vec3 i_m1;
layout(location=3) in vec4 i_uv; layout(location=4) in vec4 i_tm; layout(location=5) in vec3 i_col; layout(location=6) in vec3 i_skin;
uniform vec2 u_res; out vec2 v_uv; flat out vec4 v_tm; flat out vec3 v_col; flat out vec3 v_skin;
void main(){ vec2 p = vec2(dot(i_m0, vec3(a_q, 1.0)), dot(i_m1, vec3(a_q, 1.0)));
 gl_Position = vec4(p.x / u_res.x * 2.0 - 1.0, 1.0 - p.y / u_res.y * 2.0, 0.0, 1.0);
 v_uv = i_uv.xy + a_q * i_uv.zw; v_tm = i_tm; v_col = i_col; v_skin = i_skin; }`;

// i_tm: x texture (0 planet, 1 face, 2 ears), y mode, z alpha, w unused
const FS = `#version 300 es
precision mediump float; in vec2 v_uv; flat in vec4 v_tm; flat in vec3 v_col; flat in vec3 v_skin;
uniform sampler2D u_t0; uniform sampler2D u_t1; uniform sampler2D u_t2; out vec4 o;
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
 vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1e-10;
 return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)), d/(q.x+e), q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(0.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
void main(){
 vec4 c = v_tm.x < 0.5 ? texture(u_t0, v_uv) : v_tm.x < 1.5 ? texture(u_t1, v_uv) : texture(u_t2, v_uv);
 int mode = int(v_tm.y + 0.5);
 if (c.a > 0.002 && (mode == 1 || mode == 2 || mode == 4)) {
  vec3 rgb = c.rgb / c.a; vec3 h = rgb2hsv(rgb); vec3 t = rgb2hsv(v_col);
  if (mode == 1 || mode == 4) {
   float red = 1.0 - smoothstep(0.035, 0.085, min(h.x, 1.0 - h.x));
   float w = red * smoothstep(0.30, 0.55, h.y);
   float v = clamp(h.z * (0.45 + 0.9 * t.z), 0.0, 1.0);
   float s = t.y < 0.12 ? t.y : mix(h.y, t.y, 0.6);
   if (mode == 1) rgb = mix(rgb, hsv2rgb(vec3(t.x, s, v)), w);
   // the painted skin (the blank face, hands) → the member's own skin, the painting's light kept
   float sk = (1.0 - w) * smoothstep(0.015, 0.035, h.x) * (1.0 - smoothstep(0.11, 0.15, h.x)) * smoothstep(0.08, 0.15, h.y) * (1.0 - smoothstep(0.55, 0.65, h.y)) * smoothstep(0.5, 0.68, h.z);
   float L = h.z / 0.86;
   rgb = mix(rgb, clamp(v_skin * (0.35 + 0.72 * L), 0.0, 1.0), sk);
  } else {
   float L = dot(rgb, vec3(0.3, 0.55, 0.15));
   vec3 tint = v_col * (0.42 + 0.95 * L) + vec3(0.10) * smoothstep(0.82, 1.0, L);
   rgb = mix(rgb, clamp(tint, 0.0, 1.0), 0.68);
  }
  c = vec4(rgb * c.a, c.a);
 }
 o = c * v_tm.z;
}`;

const STRIDE = 2 * 3 + 4 + 4 + 3 + 3; // m0, m1, uv, tm, col, skin

type M = [number, number, number, number, number, number]; // a b c d e f: x' = a x + c y + e, y' = b x + d y + f
const mul = (p: M, q: M): M => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
const T = (x: number, y: number): M => [1, 0, 0, 1, x, y];
function boneM(x: number, y: number, f: Xf | undefined): M {
  if (!f) return [1, 0, 0, 1, 0, 0];
  const r = f.rot ?? 0;
  const cs = Math.cos(r);
  const sn = Math.sin(r);
  const sx = f.sx ?? 1;
  const sy = f.sy ?? 1;
  // T(pivot + d) · R · S · T(-pivot)
  const rs: M = [cs * sx, sn * sx, -sn * sy, cs * sy, 0, 0];
  return mul(mul(T(x + (f.dx ?? 0), y + (f.dy ?? 0)), rs), T(-x, -y));
}

export interface Stats2 {
  fps: number;
  ms: number;
  draws: number;
  quads: number;
}

export class MiniBatch {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private ibuf: WebGLBuffer;
  private data = new Float32Array(STRIDE * 64);
  private tex: (WebGLTexture | null)[] = [null, null, null];
  private size: [number, number][] = [[1, 1], [1, 1], [1, 1]];
  private uRes: WebGLUniformLocation | null;
  def: MiniDef2 | null = null;
  ears: EarAtlas | null = null;
  private faces: { index: Map<string, number>; S: number } | null = null;
  stats: Stats2 = { fps: 0, ms: 0, draws: 0, quads: 0 };
  private frames = 0;
  private fpsT = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    this.prog = p;
    gl.useProgram(p);
    this.uRes = gl.getUniformLocation(p, 'u_res');
    gl.uniform1i(gl.getUniformLocation(p, 'u_t0'), 0);
    gl.uniform1i(gl.getUniformLocation(p, 'u_t1'), 1);
    gl.uniform1i(gl.getUniformLocation(p, 'u_t2'), 2);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const q = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, q);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.ibuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf);
    const sizes = [3, 3, 4, 4, 3, 3];
    let off = 0;
    sizes.forEach((n, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, STRIDE * 4, off * 4);
      gl.vertexAttribDivisor(i + 1, 1);
      off += n;
    });
    gl.bindVertexArray(null);
  }

  private upload(unit: number, src: TexImageSource, w: number, h: number) {
    const gl = this.gl;
    const t = this.tex[unit] ?? gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !(src instanceof ImageBitmap));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.tex[unit] = t;
    this.size[unit] = [w, h];
  }

  private static async bitmap(src: string) {
    const r = await fetch(src);
    if (!r.ok) throw new Error(`${src}: ${r.status}`);
    return createImageBitmap(await r.blob(), { premultiplyAlpha: 'premultiply' });
  }

  /** the planet: its def + atlas (base: the folder the def's atlas path is relative to) */
  async setPlanet(def: MiniDef2, base: string) {
    const b = await MiniBatch.bitmap(`${base}/${def.atlas}`);
    this.upload(0, b, b.width, b.height);
    b.close();
    this.def = def;
  }

  async setEars(ears: EarAtlas, base: string) {
    const b = await MiniBatch.bitmap(`${base}/${ears.src}`);
    this.upload(2, b, b.width, b.height);
    b.close();
    this.ears = ears;
  }

  /** the members' face cells (made once per member — at a home, once per visit) */
  setMembers(members: readonly Member2[], S = 128) {
    const F = this.def?.face;
    const kororin = !!F?.kororin;
    const mx = F ? Math.max(F.rx, F.ry) : 1;
    const { canvas, index } = faceAtlas(members, S, kororin, F ? [F.rx / mx, F.ry / mx] : [1, 1]);
    this.upload(1, canvas, canvas.width, canvas.height);
    this.faces = { index, S };
  }

  /** draw every mini (back to front by y) at time t (s) — one instanced draw call */
  draw(minis: readonly Mini2[], t: number) {
    const t0 = performance.now();
    const gl = this.gl;
    const def = this.def;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(this.canvas.clientWidth * dpr);
    const H = Math.round(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!def || !this.faces || !this.ears) return;
    const sorted = [...minis].sort((a, b) => a.y - b.y);
    const need = sorted.length * (def.parts.length + 3) * STRIDE;
    if (this.data.length < need) this.data = new Float32Array(need * 2);
    let n = 0;
    const [aw, ah] = this.size[0];
    const [fw, fh] = this.size[1];
    const [ew, eh] = this.size[2];
    const S = this.faces.S;
    const push = (m: M, tex: number, uv: [number, number, number, number], tw: number, th: number, mode: number, alpha: number, col: readonly number[], skin: readonly number[]) => {
      const o = n * STRIDE;
      const d = this.data;
      // x' = a qx + c qy + e  (the quad's unit square → screen)
      d[o] = m[0];
      d[o + 1] = m[2];
      d[o + 2] = m[4];
      d[o + 3] = m[1];
      d[o + 4] = m[3];
      d[o + 5] = m[5];
      d[o + 6] = uv[0] / tw;
      d[o + 7] = uv[1] / th;
      d[o + 8] = uv[2] / tw;
      d[o + 9] = uv[3] / th;
      d[o + 10] = tex;
      d[o + 11] = mode;
      d[o + 12] = alpha;
      d[o + 13] = 0;
      d[o + 14] = col[0] / 255;
      d[o + 15] = col[1] / 255;
      d[o + 16] = col[2] / 255;
      d[o + 17] = skin[0] / 255;
      d[o + 18] = skin[1] / 255;
      d[o + 19] = skin[2] / 255;
      n++;
    };
    const rect = (x: number, y: number, w: number, h: number): M => [w, 0, 0, h, x, y];
    for (const mi of sorted) {
      const tap = mi.tapAt !== undefined ? t - mi.tapAt : -1;
      const fr = frame2(def.kind, t, mi.seed, tap);
      const k = (mi.height * dpr) / def.height;
      const flip = mi.flip ? -1 : 1;
      // the def → screen: the ground point on (x, y), scaled, mirrored if flipped, lifted
      const place: M = mul(mul(T(mi.x * dpr, mi.y * dpr - fr.lift * k), [k * flip, 0, 0, k, 0, 0]), T(-def.ground[0], -def.ground[1]));
      const bm = new Map<string, M>();
      const boneOf = (id: string): M => {
        const got = bm.get(id);
        if (got) return got;
        const b = def.bones.find((x) => x.id === id);
        const m: M = b ? mul(b.parent ? boneOf(b.parent) : place, boneM(b.x, b.y, fr.bones[id])) : place;
        bm.set(id, m);
        return m;
      };
      const col = mi.member.colour;
      const skin = mi.member.spec.skin;
      const items: { z: number; fn: () => void }[] = [];
      for (const p of def.parts) items.push({ z: p.z, fn: () => push(mul(boneOf(p.bone), rect(...p.at)), 0, p.uv, aw, ah, p.mode, p.alpha ?? (p.mode === 3 ? 0.85 : 1), col, skin) });
      // ears (behind the hood's top: z below the head part)
      const ek = this.ears.kinds[mi.member.ears];
      const E = def.ears;
      const eh0 = E.size * ek.scale;
      for (const [side, base, rot] of [['l', E.l, -E.tilt + fr.earL], ['r', E.r, E.tilt + fr.earR]] as const) {
        const r = ek[side];
        const h = eh0;
        const w = (h * r[2]) / r[3];
        const em = mul(boneOf(E.bone), boneM(base[0], base[1], { rot }));
        items.push({ z: E.z, fn: () => push(mul(em, rect(base[0] - w / 2, base[1] - h * 0.92, w, h)), 2, r, ew, eh, 1, 1, col, skin) });
      }
      // the face cell
      const F = def.face;
      const row = this.faces.index.get(mi.member.id) ?? 0;
      const st = FACE_STATES.indexOf(tap >= 0 && tap < 1.6 ? 'happy' : fr.face);
      const fs = Math.max(F.rx, F.ry) / 0.46;
      items.push({ z: F.z, fn: () => push(mul(boneOf(F.bone), rect(F.x - fs, F.y - fs, fs * 2, fs * 2)), 1, [st * S, row * S, S, S], fw, fh, 0, 1, col, skin) });
      items.sort((a, b) => a.z - b.z);
      for (const it of items) it.fn();
    }
    gl.useProgram(this.prog);
    gl.uniform2f(this.uRes, W, H);
    for (let u = 0; u < 3; u++) {
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[u]);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, n * STRIDE), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
    const ms = performance.now() - t0;
    this.stats.ms = this.stats.ms * 0.9 + ms * 0.1;
    this.stats.draws = 1;
    this.stats.quads = n;
    this.frames++;
    if (t - this.fpsT >= 1) {
      this.stats.fps = this.frames / (t - this.fpsT);
      this.frames = 0;
      this.fpsT = t;
    }
  }

  /** which mini is under a canvas point (CSS px): the top-most whose box contains it */
  hit(minis: readonly Mini2[], x: number, y: number): number {
    const def = this.def;
    if (!def) return -1;
    let best = -1;
    let by = -Infinity;
    minis.forEach((m, i) => {
      const w = (m.height * def.w) / def.height;
      if (x > m.x - w / 2 && x < m.x + w / 2 && y < m.y && y > m.y - m.height && m.y > by) {
        best = i;
        by = m.y;
      }
    });
    return best;
  }
}
