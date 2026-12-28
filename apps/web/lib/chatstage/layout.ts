// Chat stage: geometry. The stage canvas is FIXED for a chat session (sized once from the layout viewport, resized only when the window / orientation really changes) so the keyboard never makes
// the 3D scene jump: the bottom panel is lifted by the keyboard inset instead and covers the lower part of the (unchanged) scene. Pure functions, tested.
export type Variant = 'back' | 'side';
export type Vp = { w: number; h: number; safeTop: number; safeBottom: number };
export type Panel = { messageH: number; commandH: number; gap: number };
export type StageBox = { top: number; height: number; width: number; panel: Panel; panelH: number; wide: boolean };

/** bottom panel: the message window (3 lines at 16 px) + the command window (one row of four 48 px buttons, or two rows at <= 340 px) */
export function stageBox(vp: Vp): StageBox {
  const wide = vp.w >= 700; const narrow = vp.w <= 340;
  const messageH = wide ? 112 : vp.h < 700 ? 84 : 92; const commandH = narrow ? 112 : 64; const gap = 8;
  const panelH = messageH + commandH + gap * 3 + vp.safeBottom;
  const top = vp.safeTop + 44; // the thin header (back button, name, きろく)
  return { top, width: vp.w, height: Math.max(220, vp.h - top - panelH + 24), panel: { messageH, commandH, gap }, panelH, wide };
}

export type Cam = { fov: number; pos: [number, number, number]; look: [number, number, number] };
export type Slot = { x: number; z: number; yaw: number; scale: number; y: number };
export type StagePlan = { cam: Cam; partners: Slot[]; self: Slot };

/** camera distance so the partner row fits the width and the standing figures fit the height (model units: a figure is 1.0 tall, about 0.7 wide with ears) */
export function fitDistance(aspect: number, fov: number, needW: number, needH: number): number {
  const t = Math.tan((fov * Math.PI) / 360);
  return Math.max(needH / (2 * t), needW / (2 * t * aspect));
}
/**
 * The scene. 'back': the partner(s) stand in front of the camera, YOUR avatar is seen from behind in the bottom foreground (rotated 180 deg, nearer to the camera, lower, so only its head and shoulders show above the panel).
 * 'side': the two stand left and right, turned 3/4 towards each other (the self figure is seen from the side-back).
 * Group: 2-4 partners in a row (an enemy row), the speaker a touch forward.
 */
export function stagePlan(box: Pick<StageBox, 'width' | 'height'>, n: number, variant: Variant = 'back'): StagePlan {
  const aspect = box.width / box.height; const fov = 30; const count = Math.max(1, Math.min(4, n));
  const rowW = variant === 'side' ? (count === 1 ? 1.68 : 0.52 * count + 0.9) : count === 1 ? 0.9 : 0.52 * count + 0.2;
  const d = fitDistance(aspect, fov, rowW, 1.42);
  const base: Cam = { fov, pos: [0, 0.62, d], look: [0, 0.42, 0] };
  const sc = count === 1 ? 1 : count === 2 ? 0.92 : count === 3 ? 0.82 : 0.7;
  const gapX = count === 1 ? 0 : 0.52 * sc + 0.03;
  const partners: Slot[] = Array.from({ length: count }, (_, i) => ({ x: (i - (count - 1) / 2) * gapX, z: 0, y: 0, yaw: 0, scale: sc }));
  if (variant === 'side') {
    const px = count === 1 ? -0.32 : -0.3; const ps = partners.map((p) => ({ ...p, x: p.x + px, yaw: 0.55 }));
    return { cam: { ...base, pos: [0, 0.55, d * 0.96] }, partners: ps, self: { x: 0.4, z: 0.15, y: 0, yaw: Math.PI - 0.55 - 0.2, scale: 1 } };
  }
  // behind and below: z towards the camera; the feet are below the visible area (hidden by the message window) so the figure reads as "standing in front"
  const selfZ = d * (count === 1 ? 0.3 : 0.42); const sx = count === 1 ? -0.2 : 0;
  return { cam: base, partners: count === 1 ? partners.map((q) => ({ ...q, x: q.x + 0.14 })) : partners, self: { x: sx, z: selfZ, y: count === 1 ? -0.34 : -0.68, yaw: Math.PI, scale: count === 1 ? 0.82 : 0.8 } };
}
