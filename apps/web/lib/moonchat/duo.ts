import { HUG_P, textMaxHeight, textMaxWidth } from './bubble';
/**
 * The two-shot friend chat (prototype, `?chatlayout=duo`; `solo` = the current look): the friend on the LEFT turned a little to the right-front, your own figure on the RIGHT
 * turned a little to the left-front, one frame, one shared floor line. SPEAKER-FOCUS CAMERA: whoever speaks gets the camera (a 2D move on the flat scene): the speaker's
 * figure scales up (x1.35 of the idle two-shot size) and slides a little toward the centre, the listener scales down (x0.85) and stays at the edge; 0.4 s ease; held while
 * the line shows + 0.4 s; then back to the neutral two-shot. Pure numbers (tested); MoonChatView applies them as CSS transforms.
 */
export type DuoFocus = 'none' | 'friend' | 'me';
export type Who = 'friend' | 'me';
export const FOCUS = { speaker: 1.35, listener: 0.85, moveMs: 400, holdAfterMs: 400, slide: 0.09, edge: 0.02, turnDeg: 10 } as const;
/** wide screens: the distance between the two figures' centres, in figure widths (a phone has about 1.0; a bit more here) */
export const WIDE_GAP = 1.25;
export const ART_RATIO = 512 / 768;

export type FocusState = { focus: DuoFocus; releaseAt: number };
export const IDLE: FocusState = { focus: 'none', releaseAt: 0 };
/** how long a line holds the camera: its showing time (at least 1 s) + 0.4 s */
export const holdMs = (lineSeconds: number): number => Math.max(1000, lineSeconds * 1000) + FOCUS.holdAfterMs;
/** a line starts: its speaker takes the camera (a new line swings it, even from the other side) */
export const focusStart = (who: Who, now: number, lineSeconds: number): FocusState => ({ focus: who, releaseAt: now + holdMs(lineSeconds) });
/** time passes: the camera goes back to the neutral two-shot when the hold is over */
export const focusTick = (s: FocusState, now: number): FocusState => (s.focus !== 'none' && now >= s.releaseAt ? IDLE : s);

export type DuoGeo = { w: number; h: number; phone: boolean; floorY: number; figH: number; figW: number; slot: Record<Who, number>; /** the width of the stage the pair lives in: the screen on a phone, at most 1.6 x the figure height on a wide screen (the pair stays together in the middle) */ stageW: number; bubbleBottom: number; bubbleMaxW: number; bubbleMaxH: number; listTop: number; listH: number };
export function duoLayout(o: { w: number; h: number; bottomUi: number; /** px the feet reach down into the sticker tray (a soft overlap; ?duooverlap=1), the composer stays on top so every button remains tappable */ overlap?: number }): DuoGeo {
  const { w, h } = o;
  const phone = w < 760;
  const floorY = h - o.bottomUi - 4 + (o.overlap ?? 0); // the feet stand just above the composer's tray (or a little into it)
  // idle size: phone: each figure about 46 % of the width; wider screens: limited by the height
  // a short visible area (an open on-screen keyboard on a small phone): the bubble gets what fits (about 55 % of the room above the floor, at least 100 px) and the figures shrink to leave it
  const tight = phone && floorY - 8 < 300;
  const bubbleMaxH = tight ? Math.max(100, Math.round((floorY - 8) * 0.55)) : phone ? 190 : 200;
  // the enlarged speaker's head must still leave room for the bubble above it (and a little list): cap the idle height by what the floor line allows
  const peak = Math.max(FOCUS.speaker, HYBRID.speaker * HYBRID.push, DOLLY.push); // the tallest a head ever gets on screen (x idle height)
  const roomH = Math.max(tight ? 56 : 120, (floorY - bubbleMaxH - 26) / peak);
  // phone: each figure about 46 % of the width. Wide screens (owner: the pair was too far apart and too small): as tall as the room allows (a bubble above, the composer below), but the pair
  // (two figures and a gap of WIDE_GAP figure widths) uses at most 80 % of the width, and the pair stays together in the middle of a stage of at most 1.6 x the figure height
  const figW0 = phone ? 0.46 * w : Math.min(roomH * ART_RATIO, (0.8 * w) / (1 + WIDE_GAP));
  const figW = Math.min(figW0, roomH * ART_RATIO);
  const figH = figW / ART_RATIO;
  const gap = phone ? 0.46 * w : WIDE_GAP * figW; // slot centre to slot centre
  const slot: Record<Who, number> = phone ? { friend: 0.27 * w, me: 0.73 * w } : { friend: w / 2 - gap / 2, me: w / 2 + gap / 2 };
  const stageW = phone ? w : Math.min(w, Math.max(gap + figW, 1.6 * figH));
  const bubbleBottom = floorY - figH * peak - 12; // ONE fixed place above the tallest head any camera mode reaches: the bubble never moves vertically (owner: it was hard to read) and never covers a face
  const listTop = 8;
  // a tall screen has more room above the fixed base: the bubble may grow upward (long lines get a bigger font) while about 68 px stay for the history plates
  const maxH = phone && !tight ? Math.max(bubbleMaxH, Math.min(260, Math.floor(bubbleBottom - listTop - 60))) : bubbleMaxH;
  const listH = Math.max(0, bubbleBottom - maxH - 8 - listTop);
  return { w, h, phone, floorY, figH, figW, slot, stageW, bubbleBottom, bubbleMaxW: Math.round(phone ? w * 0.95 : Math.min(w * 0.66, 680)), bubbleMaxH: maxH, listTop, listH };
}
/** where a figure stands now: its centre x and scale (about its feet) for the camera focus */
export function figurePose(g: DuoGeo, who: Who, focus: DuoFocus): { cx: number; s: number } {
  const dir = who === 'friend' ? 1 : -1; // toward the centre
  const base = g.slot[who];
  let cx = base, s = 1;
  if (focus === who) { s = FOCUS.speaker; cx = base + dir * FOCUS.slide * g.stageW; } else if (focus !== 'none') { s = FOCUS.listener; cx = base - dir * FOCUS.edge * g.stageW; }
  // stay inside the screen
  const half = (g.figW * s) / 2;
  cx = Math.min(g.w - half - 2, Math.max(half + 2, cx));
  return { cx, s };
}
/** the bubble leans toward the speaker's side: its centre x */
export const bubbleCx = (g: DuoGeo, focus: DuoFocus): number => g.w / 2 + (focus === 'friend' ? -1 : focus === 'me' ? 1 : 0) * (g.phone ? 0.1 : 0.03) * g.stageW; // wide screens: the bubble stays (almost) centred above the pair
/** the CSS transform of a figure box that is laid out at its idle slot: translate to the pose and scale about the feet */
export function poseTransform(g: DuoGeo, who: Who, focus: DuoFocus): string {
  const p = figurePose(g, who, focus);
  return `translateX(${(p.cx - g.slot[who]).toFixed(1)}px) scale(${p.s}) perspective(700px) rotateY(${who === 'friend' ? FOCUS.turnDeg : -FOCUS.turnDeg}deg)`;
}
/** the hand-over: the friend's flat figure starts on the 3D friend's rect (`from`: feet centre x, feet y, height) and glides to its left slot */
export function handoverTransform(g: DuoGeo, from: { cx: number; bottom: number; h: number }): string {
  const k = from.h / g.figH;
  return `translate(${(from.cx - g.slot.friend).toFixed(1)}px, ${(from.bottom - g.floorY).toFixed(1)}px) scale(${k.toFixed(3)})`;
}

/** the composition: the two-shot is the default (owner 12/21); `?chatlayout=solo` keeps the friend alone */
export type ChatLayout = 'solo' | 'duo';
export const parseChatLayout = (v: string | null | undefined): ChatLayout => (v === 'solo' ? 'solo' : 'duo');
/** the bubble's bottom edge (y): FIXED (independent of who speaks, the scale and the camera push), above the tallest head any mode reaches */
export const bubbleBottomY = (g: DuoGeo, _focus?: DuoFocus): number => g.bubbleBottom;

/**
 * Speaker-focus VARIANT 'dolly' (`?duocam=dolly`): the figures keep their idle size; the CAMERA moves: the two-shot is scaled (push-in x1.35) and panned about the floor
 * line so the speaker comes toward the middle and the listener drifts to the edge, partly out of frame. 'scale' (default for now) only enlarges the speaker.
 */
export type DuoCam = 'scale' | 'dolly' | 'hybrid';
/** default: hybrid (owner 12/21: the listener stays fully on screen, the speaker grows AND the camera pushes in) */
export const parseDuoCam = (v: string | null | undefined): DuoCam => (v === 'dolly' ? 'dolly' : v === 'scale' ? 'scale' : 'hybrid');
/** how far the feet reach into the sticker tray: about 0.8 of its height (then they stand at the height of the keyboard-open framing) */
export const overlapFor = (arcH: number): number => Math.round(arcH * 0.7);
export const DOLLY = { push: FOCUS.speaker, speakerAt: 0.38, ms: 520 } as const;
/** the camera for a focus: scale about (w/2, floorY) and a pan, so the speaker's slot lands at `speakerAt` of the width (a little toward the listener's side of the middle) */
export function dollyCam(g: DuoGeo, focus: DuoFocus): { c: number; dx: number } {
  if (focus === 'none') return { c: 1, dx: 0 };
  const xs = g.slot[focus], c = DOLLY.push;
  const target = g.w / 2 + (focus === 'friend' ? DOLLY.speakerAt - 0.5 : 0.5 - DOLLY.speakerAt) * g.stageW;
  return { c, dx: target - g.w / 2 - c * (xs - g.w / 2) };
}
/** where the listener's slot ends up on screen (px): partly in frame, never fully gone */
export function dollyListenerX(g: DuoGeo, focus: 'friend' | 'me'): number {
  const { c, dx } = dollyCam(g, focus);
  const xl = g.slot[focus === 'friend' ? 'me' : 'friend'];
  return g.w / 2 + c * (xl - g.w / 2) + dx;
}
export const camTransform = (g: DuoGeo, focus: DuoFocus): string => { const { c, dx } = dollyCam(g, focus); return `translateX(${dx.toFixed(1)}px) scale(${c})`; };

/**
 * HYBRID (`?duocam=hybrid`): a push-in of the whole two-shot (x1.2) with a pan toward the speaker, plus a scale change (speaker x1.2, listener x0.9 relative; the speaker ends about x1.44 of idle).
 * The listener stays FULLY in frame (no half-cropped figure): each figure's final screen box is clamped inside the screen by a small local shift (the two may overlap in the middle).
 */
export const HYBRID = { push: 1.2, speaker: 1.2, listener: 0.9, pull: 0.35, margin: 2 } as const;
export type Pose = { s: number; shift: number };
export type DuoPoses = { cam: { c: number; dx: number }; friend: Pose; me: Pose };
export function duoPoses(g: DuoGeo, focus: DuoFocus, cam: DuoCam): DuoPoses {
  if (cam === 'dolly') return { cam: dollyCam(g, focus), friend: { s: 1, shift: 0 }, me: { s: 1, shift: 0 } };
  if (cam === 'scale' || focus === 'none') {
    const f = figurePose(g, 'friend', focus), m = figurePose(g, 'me', focus);
    return { cam: { c: 1, dx: 0 }, friend: { s: f.s, shift: f.cx - g.slot.friend }, me: { s: m.s, shift: m.cx - g.slot.me } };
  }
  const c = HYBRID.push, xs = g.slot[focus];
  // pan: the speaker moves `pull` of the way toward the middle (on the screen), through the push-in about (w/2)
  const dx = xs + (g.w / 2 - xs) * HYBRID.pull - g.w / 2 - c * (xs - g.w / 2);
  const pose = (who: Who): Pose => {
    const s = who === focus ? HYBRID.speaker : HYBRID.listener;
    const X = g.w / 2 + c * (g.slot[who] - g.w / 2) + dx;
    const half = (g.figW * s * c) / 2;
    const Xc = Math.min(g.w - HYBRID.margin - half, Math.max(HYBRID.margin + half, X));
    return { s, shift: (Xc - X) / c };
  };
  return { cam: { c, dx }, friend: pose('friend'), me: pose('me') };
}
/** the final screen box of a figure under a set of poses (for checks): centre x and half width */
export function screenBox(g: DuoGeo, who: Who, p: DuoPoses): { cx: number; half: number } {
  const x = g.slot[who] + p[who].shift;
  return { cx: g.w / 2 + p.cam.c * (x - g.w / 2) + p.cam.dx, half: (g.figW * p[who].s * p.cam.c) / 2 };
}
export const poseCss = (who: Who, p: Pose): string => `translateX(${p.shift.toFixed(1)}px) scale(${p.s}) perspective(700px) rotateY(${who === 'friend' ? FOCUS.turnDeg : -FOCUS.turnDeg}deg)`;
export const camCss = (c: { c: number; dx: number }): string => `translateX(${c.dx.toFixed(1)}px) scale(${c.c})`;

/**
 * The BACKDROP follows the camera (owner: the push-in must move the scenery too). The same push and pan as the figures' camera, with parallax:
 * the far scenery moves PARALLAX of the way (scale 1 + (c-1) * PARALLAX, pan dx * PARALLAX). The pan is clamped so the picture never shows an edge
 * (scaling about (w/2, floorY): the left/right edges stay covered while |dx| <= w * (c-1) / 2). The scale is never below 1.
 */
export const BACKDROP = { parallax: 0.6 } as const;
export function backdropCam(g: DuoGeo, cam: { c: number; dx: number }): { c: number; dx: number } {
  const c = Math.max(1, 1 + (cam.c - 1) * BACKDROP.parallax);
  const lim = (g.w * (c - 1)) / 2;
  return { c, dx: Math.max(-lim, Math.min(lim, cam.dx * BACKDROP.parallax)) };
}
export const backdropCss = (g: DuoGeo, cam: { c: number; dx: number }): { transform: string; origin: string } => {
  const b = backdropCam(g, cam);
  return { transform: b.c === 1 && b.dx === 0 ? 'none' : `translateX(${b.dx.toFixed(1)}px) scale(${b.c.toFixed(4)})`, origin: `${(g.w / 2).toFixed(1)}px ${g.floorY.toFixed(1)}px` };
};

/** the smallest font factor for a long line in the fixed bubble (0.6 of 20 px is 12 px); below it the bubble scrolls inside */
export const FIT_MIN = 0.6;

/**
 * How a long line fits the fixed bubble: `{ k, pad, lh }` = font factor (FIT_MIN..1), the clear padding round the text and the line height. Estimate: full-width glyphs and one extra
 * line of slack for the line-breaking rules. Down to 0.8 only the font shrinks; below that the padding and line height tighten as well (tight mode), then the font keeps
 * shrinking to FIT_MIN. The view starts from this and the bubble's own overflow check (BigBubble onOverflow) corrects it if the real wrap differs.
 */
export const TIGHT = { pad: 12, lh: 1.25 } as const;
export function fitPlan(chars: number, g: Pick<DuoGeo, 'bubbleMaxW' | 'bubbleMaxH'>, base: number, pad: number): { k: number; pad: number; lh: number; fits: boolean } {
  const tryIt = (k: number, pd: number, lh: number) => {
    const tw = textMaxWidth(g.bubbleMaxW, { pad: pd, p: HUG_P }), th = textMaxHeight(g.bubbleMaxH, { pad: pd, p: HUG_P });
    const perLine = Math.max(1, Math.floor(tw / (base * k * 1.04)));
    const lines = Math.ceil(chars / perLine) + (chars > perLine ? 1 : 0);
    return lines * base * k * lh <= th;
  };
  for (let k = 1; k >= FIT_MIN - 1e-9; k = +(k - 0.02).toFixed(2)) {
    if (k >= 0.8 ? tryIt(k, pad, 1.35) : tryIt(k, TIGHT.pad, TIGHT.lh)) return k >= 0.8 ? { k, pad, lh: 1.35, fits: true } : { k, pad: TIGHT.pad, lh: TIGHT.lh, fits: true };
  }
  return { k: FIT_MIN, pad: TIGHT.pad, lh: TIGHT.lh, fits: false };
}
