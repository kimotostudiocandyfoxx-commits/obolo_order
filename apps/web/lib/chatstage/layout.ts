// Chat stage: geometry (revision 3). The WebGL canvas covers the whole stage below the header and is FIXED for a chat session (sized from the layout viewport; the keyboard never resizes it).
// Three compositions, one scene: LISTENING (rest: the partner large on the left, you a small back view cropped at the right edge, the newest 2-3 lines above the heads and the history scrolling under them),
// SPEAKING (the camera orbits to the partner's side and dollies IN: your avatar large, seen from the front; the partner is a sliver at the left edge) and SINGING (the same shot a little wider so the dance fits).
// Pure functions, tested.
export type Vp = { w: number; h: number; safeTop: number; safeBottom: number };
export type Ui = { mic: number; btn: number; gap: number; car: number; row: number; bottom: number; h: number; /** height of the style row above the sticker row (0 = none) */ style: number };
export type StageBox = { top: number; height: number; width: number; wide: boolean; /** screen y where the conversation area ends (the heads start just below) */ convBottom: number; /** conversation area height */ convH: number; ui: Ui; kbBar: number; /** screen y of the partner's feet (just above the sticker row) */ feetY: number; /** the partner's figure height in px */ figH: number };

/** the bottom UI (mic row + sticker row) measured from the old chat's composer: mic 88 (80 on short screens), side buttons 52-56, sticker row 64-68 (+ `labelH`: room for the sticker names) */
export function uiMetrics(w: number, h: number, safeBottom: number, labelH = 0, styleH = 0): Ui {
  const short = h < 700; const narrow = w < 380;
  const mic = short ? 80 : 88; const btn = narrow ? 52 : 56; const gap = narrow ? 6 : 10; const car = (short ? 60 : 68) + labelH; const bottom = Math.max(10, safeBottom);
  const row = mic + 8;
  return { mic, btn, gap, car, row, bottom, h: bottom + row + car + styleH + 4, style: styleH };
}
export const KB_BAR = 58;
/** composition numbers (revision 3): the conversation is the upper CONV_FRAC of the screen (it only needs the newest 2-3 lines; the history scrolls under them), the avatars get everything below it down to the sticker row */
export const CONV_FRAC = 0.35; export const CONV_FRAC_WIDE = 0.34;
export function stageBox(vp: Vp, labelH = 0, styleH = 0): StageBox {
  const wide = vp.w >= 700; const top = vp.safeTop + 44; const ui = uiMetrics(vp.w, vp.h, vp.safeBottom, labelH, styleH);
  const feetY = vp.h - ui.h - 6; // the partner's feet stand just above the sticker row
  let convBottom = Math.round(Math.max(top + 130, vp.h * (wide ? CONV_FRAC_WIDE : CONV_FRAC)));
  const figH = Math.max(150, Math.min(feetY - (convBottom + 8), wide ? 440 : 330)); convBottom = Math.max(convBottom, Math.round(feetY - figH - 8)); // a capped figure (iPad) leaves the room to the conversation
  return { top, width: vp.w, height: Math.max(260, vp.h - top), wide, convBottom, convH: convBottom - top, ui, kbBar: KB_BAR, feetY, figH };
}

export type Cam = { fov: number; pos: [number, number, number]; look: [number, number, number] };
export type Slot = { x: number; z: number; yaw: number; scale: number; y: number };
export type StagePlan = { /** LISTENING */ cam: Cam; /** SPEAKING: in front of your avatar, on the partner's side, dollied in */ turn: Cam; /** SINGING: the same side, wider */ sing: Cam; /** the yaw your avatar has when the camera is turned (it turns to face the partner, so the camera sees it from the front) */ turnYaw: number; partners: Slot[]; self: Slot };

export function fitDistance(aspect: number, fov: number, needW: number): number { const t = Math.tan((fov * Math.PI) / 360); return needW / (2 * t * aspect); }
/** a horizontal camera at distance d from the subject plane, and the height that puts world height `y` at screen fraction `f` (0 top .. 1 bottom) of a canvas */
export const camHeightFor = (fov: number, d: number, y: number, f: number): number => y - (1 - 2 * f) * d * Math.tan((fov * Math.PI) / 360);

export const FOV = 30;
/** a figure is 1.0 tall (ears included); its head's top is at HEAD_Y */
export const HEAD_Y = 0.96;
/** the composition numbers (everything the owner tunes): screen fractions of the canvas width / height */
export const COMP = {
  /** partners' centres across the screen, by group size (1:1: 0.32) */
  partnerU: [[0.32], [0.2, 0.5], [0.17, 0.36, 0.55], [0.13, 0.28, 0.43, 0.58]] as number[][],
  partnerScale: [1, 0.85, 0.75, 0.65], /** groups: the feet stand this many px higher, so the name plates under them clear the sticker row */ groupLift: 30,
  /** the partner turns only this much (rad) towards you: nearly frontal */
  partnerYaw: 0.3,
  /** you at rest: a small back view at the right edge, partly cropped */
  selfU: 1.0, selfScale: 0.7, selfZ: 0.2, selfDrop: 0.09, selfYaw: Math.PI - 0.5,
  /** speaking: your figure's height as a fraction of the canvas height (the dolly-in), and where its head's top is (fraction below the conversation) */
  speakFig: 0.52, speakHeadF: 0.045, /** how far past the line to the partner the camera swings (rad): small = the partner stays a sliver at the left edge */ swing: 0.5, swingSing: 0.58,
  /** singing: wider, so the dance fits */
  singFig: 0.4, singHeadF: 0.02,
};
/**
 * World (a figure is 1.0 tall). The camera looks along -z from (0, yc, d). The partner's size is solved from the box (`figH` px between the conversation and the sticker row) and its x from where it should
 * stand on the screen; you stand nearer and lower, small and at the right edge. The yaws: the partner turns a little towards you (nearly frontal); you are seen from behind and a little from the left.
 */
export function stagePlan(box: Pick<StageBox, 'width' | 'height' | 'convBottom' | 'top' | 'feetY' | 'figH'>, n: number): StagePlan {
  const count = Math.max(1, Math.min(4, n)); const aspect = box.width / box.height; const tn = Math.tan((FOV * Math.PI) / 360);
  const sc = COMP.partnerScale[count - 1]; const us = COMP.partnerU[count - 1];
  const headF = (box.convBottom + 14 - box.top) / box.height; const feetF = (box.feetY - (count > 1 ? COMP.groupLift : 0) - box.top) / box.height; // the partner's head top / feet on the canvas (fractions)
  const zP = (i: number) => (count === 1 ? -0.2 : -0.28 + (i % 2) * 0.1);
  const D = HEAD_Y / (2 * tn * Math.max(0.1, feetF - headF)); // the distance (to the partner plane) at which a 1.0 figure spans head -> feet
  const d = D + zP(0);
  const yc = HEAD_Y - (1 - 2 * headF) * D * tn; // camera height: the partner's head top at headF
  const xAt = (u: number, z: number) => (2 * u - 1) * (d - z) * tn * aspect;
  const partners: Slot[] = Array.from({ length: count }, (_, i) => ({ x: xAt(us[i], zP(i)), z: zP(i), y: 0, yaw: COMP.partnerYaw * (1 - i * 0.08), scale: sc }));
  const sz = COMP.selfZ; const ss = count === 1 ? COMP.selfScale : COMP.selfScale * 0.95;
  const self: Slot = { x: xAt(count === 1 ? COMP.selfU : COMP.selfU - 0.02, sz), z: sz, y: 0, yaw: -COMP.selfYaw, scale: ss };
  // your avatar is nearer the camera: solve its height so its head sits `selfDrop` below the partners' heads
  const headS = headF + COMP.selfDrop; self.y = yc + (1 - 2 * headS) * (d - sz) * tn - HEAD_Y * ss;
  const cam: Cam = { fov: FOV, pos: [0, yc, d], look: [0, yc, 0] };
  // the turn: the camera orbits to the partner's side and looks at your avatar from the front
  const mid = partners[count - 1]; const toP = Math.atan2(mid.x - self.x, mid.z - self.z); const gx = count > 1 ? 0.2 : 0; const az = toP + COMP.swing + gx; const azSing = toP + COMP.swingSing + gx;
  const eyeY = self.y + HEAD_Y * ss;
  const shot = (fig: number, hf: number, az: number): Cam => { const Dt = ss / (2 * tn * fig); const hF = (box.convBottom - box.top) / box.height + hf; const yt = camHeightFor(FOV, Dt, eyeY, hF); return { fov: FOV, pos: [self.x + Math.sin(az) * Dt, yt, self.z + Math.cos(az) * Dt], look: [self.x, yt, self.z] }; };
  const turn = shot(COMP.speakFig, COMP.speakHeadF, az); const sing = shot(COMP.singFig, COMP.singHeadF, azSing);
  return { cam, turn, sing, turnYaw: az - 0.3, partners, self };
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const TURN_S = 0.7;
/** the camera at turn amount c (0 = LISTENING, 1 = SPEAKING: in front of you, dollied in, 2 = SINGING: the same, wider): an orbit around your avatar (angle and radius), the height / look / fov blended */
export function camAt(p: StagePlan, c: number): Cam {
  if (c > 1) { const w = Math.min(1, c - 1); const t = p.turn, g = p.sing; const L = (x: number, y: number) => x + (y - x) * w; return { fov: L(t.fov, g.fov), pos: [L(t.pos[0], g.pos[0]), L(t.pos[1], g.pos[1]), L(t.pos[2], g.pos[2])], look: [L(t.look[0], g.look[0]), L(t.look[1], g.look[1]), L(t.look[2], g.look[2])] }; }
  const k = c; const a = p.cam, b = p.turn; const kk = Math.min(1, Math.max(0, k)); if (kk <= 0) return a; if (kk >= 1) return b;
  const px = p.self.x, pz = p.self.z; const va = [a.pos[0] - px, a.pos[2] - pz], vb = [b.pos[0] - px, b.pos[2] - pz];
  const ang = (v: number[]) => Math.atan2(v[0], v[1]); const rad = (v: number[]) => Math.hypot(v[0], v[1]);
  let da = ang(vb) - ang(va); while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  const an = ang(va) + da * kk; const r = rad(va) + (rad(vb) - rad(va)) * kk; const L = (x: number, y: number) => x + (y - x) * kk;
  return { fov: L(a.fov, b.fov), pos: [px + Math.sin(an) * r, L(a.pos[1], b.pos[1]), pz + Math.cos(an) * r], look: [L(a.look[0], b.look[0]), L(a.look[1], b.look[1]), L(a.look[2], b.look[2])] };
}
/** the turn amount `elapsed` s after the target changed from `from` to `to` (smooth ease, TURN_S long; reduced = at once) */
export function turnK(from: number, to: number, elapsed: number, reduced = false): number { if (reduced) return to; return from + (to - from) * ease(elapsed / TURN_S); }
/** your avatar's yaw at turn amount k: the back view at rest, turned to face the partner / the turned camera at 1 (the short way round) */
export function selfYawAt(p: StagePlan, k: number): number { let d = p.turnYaw - p.self.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return p.self.yaw + d * ease(Math.min(1, Math.max(0, k))); }
