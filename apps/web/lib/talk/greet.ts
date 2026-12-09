import { CHARACTER_MINI, MINI_ANIMALS, miniSeedOf, type DachiCharacter, type MiniVoiceSpec } from '@obolo/shared';

/**
 * Client 2026-12-09: joining a group, or opening it after a while — everyone there says 「やぁ」 one after another
 * (components/talk/TalkScene.tsx `greet`). Pure: greet.test.ts.
 */

/** after this long away the 「やぁ」s come again */
export const GREET_AFTER_MS = 6 * 60 * 60 * 1000;
/** at most this many say it (a big group: the ones who spoke last) */
export const GREET_MAX = 4;

/** whether to greet: never opened here before, or away long enough */
export function shouldGreet(lastOpened: number | null, now: number): boolean {
  return lastOpened == null || !Number.isFinite(lastOpened) || now - lastOpened >= GREET_AFTER_MS;
}

/** a member's mini voice when no line of theirs carried one: steady per person (their animal and seed from their id) */
export function fallbackSpec(id: string): MiniVoiceSpec {
  const seed = miniSeedOf(id);
  return { animal: MINI_ANIMALS[seed % MINI_ANIMALS.length], pitch: 'mid', seed };
}

type Member = { id: string; me?: boolean; character?: DachiCharacter | string | null };
type Line = { senderId?: string | null; character?: string | null; mini?: MiniVoiceSpec | null; createdAt?: string };

/** who says 「やぁ」 and in which voice: the others (not you), the ones who spoke most recently first, at most GREET_MAX */
export function greetPeople(members: readonly Member[], lines: readonly Line[] = []): { id: string; spec: MiniVoiceSpec }[] {
  const spoke = new Map<string, number>();
  const spec = new Map<string, MiniVoiceSpec>();
  lines.forEach((l, k) => {
    const who = l.character ?? l.senderId;
    if (!who) return;
    spoke.set(who, k);
    if (l.mini) spec.set(who, l.mini);
  });
  const others = members.filter((m) => !m.me);
  const order = others
    .map((m, k) => ({ m, k, last: spoke.get(m.character ?? m.id) ?? -1 }))
    .sort((a, b) => b.last - a.last || a.k - b.k)
    .slice(0, GREET_MAX);
  return order.map(({ m }) => {
    const key = m.character ?? m.id;
    const ch = m.character ? (CHARACTER_MINI as Record<string, MiniVoiceSpec | undefined>)[m.character] : undefined;
    return { id: m.id, spec: ch ?? spec.get(key) ?? fallbackSpec(m.id) };
  });
}

const KEY = (groupId: string) => `obolo.groupHello.${groupId}`;

/** when this group was last opened on this device (null: never / storage blocked) */
export function lastOpened(groupId: string): number | null {
  try {
    const v = window.localStorage.getItem(KEY(groupId));
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}
export function markOpened(groupId: string, now = Date.now()): void {
  try {
    window.localStorage.setItem(KEY(groupId), String(now));
  } catch {
    /* private mode: the 「やぁ」s just come each time */
  }
}
