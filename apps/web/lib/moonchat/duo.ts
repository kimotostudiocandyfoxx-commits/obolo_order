/**
 * The two-shot friend chat (prototype, `?chatlayout=duo`; `solo` = the current look): the friend on the LEFT turned a little to the right-front, your own figure on the RIGHT
 * turned a little to the left-front, one frame, one shared floor line. SPEAKER-FOCUS CAMERA: whoever speaks gets the camera (a 2D move on the flat scene): the speaker's
 * figure scales up (x1.35 of the idle two-shot size) and slides a little toward the centre, the listener scales down (x0.85) and stays at the edge; 0.4 s ease; held while
 * the line shows + 0.4 s; then back to the neutral two-shot. Pure numbers (tested); MoonChatView applies them as CSS transforms.
 */
export type DuoFocus = 'none' | 'friend' | 'me';
export type Who = 'friend' | 'me';
export const FOCUS = { speaker: 1.35, listener: 0.85, moveMs: 400, holdAfterMs: 400, slide: 0.09, edge: 0.02, turnDeg: 10 } as const;
export const ART_RATIO = 512 / 768;

export type FocusState = { focus: DuoFocus; releaseAt: number };
export const IDLE: FocusState = { focus: 'none', releaseAt: 0 };
/** how long a line holds the camera: its showing time (at least 1 s) + 0.4 s */
export const holdMs = (lineSeconds: number): number => Math.max(1000, lineSeconds * 1000) + FOCUS.holdAfterMs;
/** a line starts: its speaker takes the camera (a new line swings it, even from the other side) */
export const focusStart = (who: Who, now: number, lineSeconds: number): FocusState => ({ focus: who, releaseAt: now + holdMs(lineSeconds) });
/** time passes: the camera goes back to the neutral two-shot when the hold is over */
export const focusTick = (s: FocusState, now: number): FocusState => (s.focus !== 'none' && now >= s.releaseAt ? IDLE : s);

export type DuoGeo = { w: number; h: number; phone: boolean; floorY: number; figH: number; figW: number; slot: Record<Who, number>; bubbleBottom: number; bubbleMaxW: number; bubbleMaxH: number; listTop: number; listH: number };
export function duoLayout(o: { w: number; h: number; bottomUi: number }): DuoGeo {
  const { w, h } = o;
  const phone = w < 760;
  const floorY = h - o.bottomUi - 4; // the feet stand just above the composer's mic
  // idle size: phone: each figure about 46 % of the width; wider screens: limited by the height
  const bubbleMaxH = phone ? 190 : 200;
  // the enlarged speaker's head must still leave room for the bubble above it (and a little list): cap the idle height by what the floor line allows
  const roomH = Math.max(120, (floorY - bubbleMaxH - 26) / FOCUS.speaker);
  const figW0 = phone ? 0.46 * w : Math.min(0.2 * w, (0.34 * h) * ART_RATIO);
  const figW = Math.min(figW0, roomH * ART_RATIO);
  const figH = figW / ART_RATIO;
  const slot: Record<Who, number> = phone ? { friend: 0.27 * w, me: 0.73 * w } : { friend: 0.3 * w, me: 0.7 * w };
  const bubbleBottom = floorY - figH * FOCUS.speaker - 14; // above the tallest (focused) head: never over a face
  const listTop = 8;
  const listH = Math.max(0, bubbleBottom - bubbleMaxH - 8 - listTop);
  return { w, h, phone, floorY, figH, figW, slot, bubbleBottom, bubbleMaxW: Math.round(phone ? w * 0.9 : w * 0.62), bubbleMaxH, listTop, listH };
}
/** where a figure stands now: its centre x and scale (about its feet) for the camera focus */
export function figurePose(g: DuoGeo, who: Who, focus: DuoFocus): { cx: number; s: number } {
  const dir = who === 'friend' ? 1 : -1; // toward the centre
  const base = g.slot[who];
  let cx = base, s = 1;
  if (focus === who) { s = FOCUS.speaker; cx = base + dir * FOCUS.slide * g.w; } else if (focus !== 'none') { s = FOCUS.listener; cx = base - dir * FOCUS.edge * g.w; }
  // stay inside the screen
  const half = (g.figW * s) / 2;
  cx = Math.min(g.w - half - 2, Math.max(half + 2, cx));
  return { cx, s };
}
/** the bubble leans toward the speaker's side: its centre x */
export const bubbleCx = (g: DuoGeo, focus: DuoFocus): number => g.w / 2 + (focus === 'friend' ? -1 : focus === 'me' ? 1 : 0) * 0.1 * g.w;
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
/** the bubble's bottom edge (y): just above the speaker's head (neutral: above the idle heads; focus: above the enlarged head), so it never covers a face */
export const bubbleBottomY = (g: DuoGeo, focus: DuoFocus): number => g.floorY - g.figH * (focus === 'none' ? 1 : FOCUS.speaker) - 14;

/**
 * Speaker-focus VARIANT 'dolly' (`?duocam=dolly`): the figures keep their idle size; the CAMERA moves: the two-shot is scaled (push-in x1.35) and panned about the floor
 * line so the speaker comes toward the middle and the listener drifts to the edge, partly out of frame. 'scale' (default for now) only enlarges the speaker.
 */
export type DuoCam = 'scale' | 'dolly';
export const parseDuoCam = (v: string | null | undefined): DuoCam => (v === 'dolly' ? 'dolly' : 'scale');
export const DOLLY = { push: FOCUS.speaker, speakerAt: 0.38, ms: 520 } as const;
/** the camera for a focus: scale about (w/2, floorY) and a pan, so the speaker's slot lands at `speakerAt` of the width (a little toward the listener's side of the middle) */
export function dollyCam(g: DuoGeo, focus: DuoFocus): { c: number; dx: number } {
  if (focus === 'none') return { c: 1, dx: 0 };
  const xs = g.slot[focus], c = DOLLY.push;
  const target = focus === 'friend' ? DOLLY.speakerAt * g.w : (1 - DOLLY.speakerAt) * g.w;
  return { c, dx: target - g.w / 2 - c * (xs - g.w / 2) };
}
/** where the listener's slot ends up on screen (px): partly in frame, never fully gone */
export function dollyListenerX(g: DuoGeo, focus: 'friend' | 'me'): number {
  const { c, dx } = dollyCam(g, focus);
  const xl = g.slot[focus === 'friend' ? 'me' : 'friend'];
  return g.w / 2 + c * (xl - g.w / 2) + dx;
}
export const camTransform = (g: DuoGeo, focus: DuoFocus): string => { const { c, dx } = dollyCam(g, focus); return `translateX(${dx.toFixed(1)}px) scale(${c})`; };
