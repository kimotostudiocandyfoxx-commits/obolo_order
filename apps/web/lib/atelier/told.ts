import { loadDay } from '@/lib/onboarding/progress';
import { MAKE_TOLD } from '@/lib/onboarding/workshop';
import { UNLOCK_DAY } from './unlock';

/**
 * SYS-S001 ⑥ (M-R349): on a day of the first journey that opens a new kind of work (days 3–10), that kind can be made
 * only once OBOLON has told it in the Moon workshop (「お前は、ついに、〜を、作れるようになる。」, the story's TOLD step).
 * Before — on the planet in the morning, or on a day whose 88 minutes ran out on the planet before the workshop — the
 * kind waits (「ただし、その日の新しい作品は、また明日」); the next day the story goes on from the planet, reaches the
 * workshop, and the kind opens. The kinds of the days before stay open. Read from the day's saved progress (the story
 * keeps it on the device, as it does the 88 minutes) and, once the day is finished, from the server's journey state.
 */
const FIRST = Math.min(...Object.values(UNLOCK_DAY).filter((d) => d >= 3));
const LAST = Math.max(...Object.values(UNLOCK_DAY));

export function kindToldToday(
  me: { id: string; journeyDay: number; journeyCompletedAt: string | null } | null | undefined,
  read: (day: number, userId: string) => { answers?: Record<string, string> } | null = loadDay,
): boolean {
  if (!me) return true;
  const day = me.journeyDay;
  if (day < FIRST || day > LAST || me.journeyCompletedAt) return true;
  return read(day, me.id)?.answers?.[MAKE_TOLD] === 'true';
}
