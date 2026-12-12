import type { ChatMood, FxPlan } from './chatFx';

/**
 * client 2026-12-12 (chat style lab) — the majestic pose a speaker strikes for a line, in three intensities:
 * 1 an elegant god-statue pose for everyday talk, 2 a big dramatic stance for "!", laughs and excitement,
 * 3 the special-move pose, only with the RPG cut-in. It reads the same escalation the chat already decides
 * (lib/talk/chatFx fxPlan), so a quiet chat stays elegant and the cut-ins stay rare.
 */
export type PoseLevel = 1 | 2 | 3;

const LIVELY: readonly ChatMood[] = ['joy', 'laugh', 'surprise', 'celebrate', 'praise', 'shock', 'magic', 'angry', 'moved'];

export function poseLevel(text: string, plan: Pick<FxPlan, 'cutIn' | 'mood' | 'textFx' | 'gag'>): PoseLevel {
  if (plan.cutIn) return 3;
  if (/[!！]/.test(text) || plan.gag || (plan.textFx && LIVELY.includes(plan.mood)) || LIVELY.includes(plan.mood)) return 2;
  return 1;
}
