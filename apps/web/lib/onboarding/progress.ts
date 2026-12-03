import type { StoryProgress } from '@/components/onboarding/StoryPlayer';

const KEY = 'obolo.story.day1';
const dayKey = (day: number) => (day === 1 ? KEY : `obolo.story.day${day}`);

export interface SavedDay1 extends StoryProgress {
  code: string;
}

export function loadDay1(): SavedDay1 | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SavedDay1) : null;
  } catch {
    return null;
  }
}

export function saveDay1(p: SavedDay1) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function clearDay1() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Story progress for days 2+ (keyed by user so two test accounts on one device do not mix). */
export function loadDay(day: number, userId: string): StoryProgress | null {
  try {
    const raw = localStorage.getItem(`${dayKey(day)}.${userId}`);
    return raw ? (JSON.parse(raw) as StoryProgress) : null;
  } catch {
    return null;
  }
}

export function saveDay(day: number, userId: string, p: StoryProgress) {
  try {
    localStorage.setItem(`${dayKey(day)}.${userId}`, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function clearDay(day: number, userId: string) {
  try {
    localStorage.removeItem(`${dayKey(day)}.${userId}`);
  } catch {
    /* ignore */
  }
}

/**
 * Client 2026-12-03 (days 4–11 rewritten, M-R401/M-R403): a saved place is a step number, which means nothing in another
 * version of the day's script. A save now carries the script it was made in (`sig`: its scene ids and length) and the
 * scene it was in. Resuming in another script: the start of that scene if the new script has it, else the day from its
 * start. A save from before this (no `sig`) of a rewritten day (4–11) starts the day again; days 1–3 keep their step.
 */
export type SavedPlace = import('@/components/onboarding/StoryPlayer').StoryProgress & { sig?: string; scene?: string };
type Stepish = { t: string; id?: string };

export function scriptSig(steps: readonly Stepish[]): string {
  const ids = steps.filter((s) => s.t === 'scene').map((s) => s.id ?? '').join(',');
  let h = 2166136261;
  for (let k = 0; k < ids.length; k++) h = Math.imul(h ^ ids.charCodeAt(k), 16777619) >>> 0;
  return `${steps.length}-${h.toString(36)}`;
}

/** the scene the step at i is in ('' before the first) */
export function sceneAt(steps: readonly Stepish[], i: number): string {
  for (let k = Math.min(i, steps.length - 1); k >= 0; k--) if (steps[k].t === 'scene') return steps[k].id ?? '';
  return '';
}

/** the place to resume at in these steps (null: from the start) */
export function resumePlace(saved: SavedPlace | null, steps: readonly Stepish[], day: number): SavedPlace | null {
  if (!saved) return null;
  const sig = scriptSig(steps);
  if (saved.sig === sig) return saved;
  if (!saved.sig) return day >= 4 ? { ...saved, i: 0 } : saved;
  const at = saved.scene ? steps.findIndex((s) => s.t === 'scene' && s.id === saved.scene) : -1;
  return { ...saved, i: at >= 0 ? at : 0 };
}

/** the save with its script and scene */
export function withPlace(p: import('@/components/onboarding/StoryPlayer').StoryProgress, steps: readonly Stepish[]): SavedPlace {
  return { ...p, sig: scriptSig(steps), scene: sceneAt(steps, p.i) };
}
