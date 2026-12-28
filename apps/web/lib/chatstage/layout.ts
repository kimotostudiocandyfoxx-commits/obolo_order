// Chat stage: geometry. The WebGL canvas covers the whole stage below the header and is FIXED for a chat session (sized from the layout viewport; the keyboard never resizes it).
// The upper ~54 % is the conversation (DOM, over the canvas); the avatars stand below it: the partner(s) on the LEFT, you on the RIGHT seen from behind, both turned a little towards each other.
// Speaking turns the camera round to the partner's side (`turn`) so you see your own avatar from the front. Pure functions, tested.
export type Vp = { w: number; h: number; safeTop: number; safeBottom: number };
export type Ui = { mic: number; btn: number; gap: number; car: number; row: number; bottom: number; h: number };
export type StageBox = { top: number; height: number; width: number; wide: boolean; /** screen y where the conversation area ends (the heads start just below) */ convBottom: number; /** conversation area height */ convH: number; ui: Ui; kbBar: number };

/** the bottom UI (mic row + sticker row) measured from the old chat's composer: mic 88 (80 on short screens), side buttons 52-56, sticker row 64 */
export function uiMetrics(w: number, h: number, safeBottom: number): Ui {
  const short = h < 700; const narrow = w < 380;
  const mic = short ? 80 : 88; const btn = narrow ? 52 : 56; const gap = narrow ? 6 : 10; const car = short ? 60 : 68; const bottom = Math.max(10, safeBottom);
  const row = mic + 8;
  return { mic, btn, gap, car, row, bottom, h: bottom + row + car + 4 };
}
export const KB_BAR = 58;
export function stageBox(vp: Vp): StageBox {
  const wide = vp.w >= 700; const top = vp.safeTop + 44; const ui = uiMetrics(vp.w, vp.h, vp.safeBottom);
  const convBottom = Math.round(Math.max(top + 150, vp.h * (wide ? 0.5 : 0.54)));
  return { top, width: vp.w, height: Math.max(260, vp.h - top), wide, convBottom, convH: convBottom - top, ui, kbBar: KB_BAR };
}

export type Cam = { fov: number; pos: [number, number, number]; look: [number, number, number] };
export type Slot = { x: number; z: number; yaw: number; scale: number; y: number };
export type StagePlan = { cam: Cam; /** the camera when you speak: in front of your avatar, on the partner's side */ turn: Cam; /** the yaw your avatar has when the camera is turned (it turns to face the partner, so the camera sees it from the front) */ turnYaw: number; partners: Slot[]; self: Slot };

export function fitDistance(aspect: number, fov: number, needW: number): number { const t = Math.tan((fov * Math.PI) / 360); return needW / (2 * t * aspect); }
/** a horizontal camera at distance d from the subject plane, and the height that puts world height `y` at screen fraction `f` (0 top .. 1 bottom) of a canvas */
export const camHeightFor = (fov: number, d: number, y: number, f: number): number => y - (1 - 2 * f) * d * Math.tan((fov * Math.PI) / 360);

const FOV = 30;
/**
 * World (a figure is 1.0 tall): partner(s) a little behind and to the LEFT, you in front and to the RIGHT. The yaws make the two face each other: the partner turns 3/4 towards you
 * (seen from the front), you turn towards the partner (seen from behind and the side). `headF`: the screen fraction (of the canvas) where the heads' tops are.
 */
export function stagePlan(box: Pick<StageBox, 'width' | 'height' | 'convBottom' | 'top'>, n: number): StagePlan {
  const count = Math.max(1, Math.min(4, n)); const aspect = box.width / box.height;
  const sc = count === 1 ? 1 : count === 2 ? 0.9 : count === 3 ? 0.8 : 0.7; const pw = 0.62 * sc; // a partner's width with room
  const gx = count === 1 ? 0 : pw * 0.86;
  const selfX = count === 1 ? 0.36 : 0.5 + (count - 1) * gx * 0.5 * 0.2; const pL = count === 1 ? -0.38 : -(selfX - 0.1) - (count - 1) * gx * 0.5 - 0.1;
  const partners: Slot[] = Array.from({ length: count }, (_, i) => ({ x: pL + i * gx, z: count === 1 ? -0.2 : -0.28 + (i % 2) * 0.1, y: 0, yaw: 0, scale: sc }));
  // face each other
  const self: Slot = { x: selfX, z: count === 1 ? 0.32 : 0.3, y: 0, yaw: 0, scale: count === 1 ? 1 : 0.95 };
  const mid = partners[count - 1];
  partners.forEach((p, i) => { p.yaw = Math.min(0.95, Math.atan2(self.x - p.x, self.z - p.z) * (0.8 - i * 0.03)); });
  self.yaw = -(Math.PI - 0.5); // towards the partner, but mostly turned away: seen from behind (back 3/4, left)
  const left = Math.min(...partners.map((p) => p.x)) - 0.38 * sc; const right = self.x + 0.38;
  const needW = Math.max(1.2, right - left + 0.06); const cx = (left + right) / 2;
  const d = fitDistance(aspect, FOV, needW);
  const headF = (box.convBottom + 10 - box.top) / box.height; // heads' tops
  const yc = camHeightFor(FOV, d, 1.0 * (count === 1 ? 0.92 : 0.8), headF);
  const cam: Cam = { fov: FOV, pos: [cx, yc, d], look: [cx, yc, 0] };
  // your avatar is nearer the camera: lower it so its head sits a little below the partners' heads (perspective would raise it)
  const tn = Math.tan((FOV * Math.PI) / 360); const headS = headF + 0.03; const ndc = 1 - 2 * headS;
  self.y = ndc * (d - self.z) * tn + yc - self.scale;
  // the turn: the camera orbits to the partner's side and looks at your avatar from the front; it stops short of the partner (who is out of frame on a portrait screen)
  const toP = Math.atan2(mid.x - self.x, mid.z - self.z); const az = toP + 0.7;
  const fig = Math.min(0.5, 0.36 + (box.width / box.height) * 0.1); // your figure's height as a fraction of the canvas
  const D = 1 / (2 * tn * fig); const eye = self.y + self.scale; const yt = camHeightFor(FOV, D, eye, headF + 0.02);
  const turn: Cam = { fov: FOV, pos: [self.x + Math.sin(az) * D, yt, self.z + Math.cos(az) * D], look: [self.x, yt, self.z] };
  return { cam, turn, turnYaw: az - 0.3, partners, self };
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const TURN_S = 0.7;
/** the camera at turn amount k (0 = the rest shot, 1 = in front of you): an orbit around your avatar (angle and radius), the height / look / fov blended */
export function camAt(p: StagePlan, k: number): Cam {
  const a = p.cam, b = p.turn; const kk = Math.min(1, Math.max(0, k)); if (kk <= 0) return a; if (kk >= 1) return b;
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
