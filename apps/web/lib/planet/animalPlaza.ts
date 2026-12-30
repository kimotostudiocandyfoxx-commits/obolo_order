import { avatarSpecOf, type AvatarSpec } from '@/lib/avatar/spec';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { capsFor, tierOfIndex } from '@/lib/perf/qualityTier';
import { memberLookOf } from '@/lib/core/memberLook';
import type { CoreAroundMember } from '@/lib/core/types';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';

/**
 * THE ANIMAL PLAZA SWITCH (owner 2026-12-30: "align Jupiter and Mercury to the new animals"): the plaza's hero AND friends are the unified 3D animal (AvatarSpec: animal x colour x look x robe)
 * riding Bati (Jupiter) / the jelly (Mercury), instead of the old kit figures (createPlanetMini { member: kit id }). DEFAULT OFF until the owner's iPad check; the kit path stays as the fallback.
 *   ?animalplaza=1 / 0   force on / off in a session (NOT `?animal=`: that is already the animal id of the landing / departure spec)
 *   ANIMAL_PLAZA_DEFAULT the build default (flip to true after the iPad check)
 * Pure (no DOM besides the query read); the scene side is components/meadow/animalPlaza.ts.
 */
export const ANIMAL_PLAZA_DEFAULT = false;
/** the live 3D riders at most (CHAT-3D / Moon budget rule); every other friend is a baked billboard of the same animal on the same mount */
export const ANIMAL_LIVE_MAX = 6;
/** ?live=N overrides the live rider count (0..6; QA / perf tuning) */
export function animalLiveMax(search: string | null = typeof window !== 'undefined' ? window.location.search : null): number {
  const v = search ? new URLSearchParams(search).get('live') : null;
  const n = v === null || v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(ANIMAL_LIVE_MAX, Math.floor(n))) : ANIMAL_LIVE_DEFAULT;
}
/** the default live count (measured: each live rider = +4 draws, +9k..18k tris; 2 live = 40 draws / 69k tris, 3 live = 48 / 87k = over the Jupiter budget of 45 / 80k; RIDER.md 12) */
export const ANIMAL_LIVE_DEFAULT = 2;
/** the planets that have an animal mount (a Bati form): Jupiter and Mercury */
export const ANIMAL_PLAZA_FORMS = ['jupiter', 'mercury'] as const;
export type AnimalPlazaForm = (typeof ANIMAL_PLAZA_FORMS)[number];
export const animalPlazaFormOf = (form: string): AnimalPlazaForm | null => ((ANIMAL_PLAZA_FORMS as readonly string[]).includes(form) ? (form as AnimalPlazaForm) : null);

export function animalPlazaOn(search: string | null = typeof window !== 'undefined' ? window.location.search : null): boolean {
  const v = search ? new URLSearchParams(search).get('animalplaza') : null;
  return v === '1' ? true : v === '0' ? false : ANIMAL_PLAZA_DEFAULT;
}

/** the mock plaza's six friend cells (Friend.who % 6): a deterministic animal x colour each, never the same animal twice among the six */
export const MOCK_FRIEND_CELLS = 6;
export function mockFriendSpec(who: number): AvatarSpec {
  const i = ((who % MOCK_FRIEND_CELLS) + MOCK_FRIEND_CELLS) % MOCK_FRIEND_CELLS;
  const animal = PROFILE_ANIMAL_IDS[(i * 3 + 1) % PROFILE_ANIMAL_IDS.length]; // 8 animals, step 3 = 6 distinct
  const colour = MEMBER_COLOR_IDS[(i * 5 + 2) % MEMBER_COLOR_IDS.length];
  return avatarSpecOf({ animal, colour, look: ['normal', 'soft', 'bold'][i % 3], robe: null })!;
}

/** real members' specs by Friend.who (the plaza provider registers memberLookOf(userId, aroundMember).spec here); a missing one = the mock above */
const registry = new Map<number, AvatarSpec>();
export const registerPlazaSpec = (who: number, spec: AvatarSpec | null): void => void (spec ? registry.set(who, spec) : registry.delete(who));
export const clearPlazaSpecs = (): void => registry.clear();
export const plazaSpecOf = (who: number): AvatarSpec => registry.get(who) ?? mockFriendSpec(who);
/** the stable key of what a friend is drawn as (billboard cell and live rider are the same key = no figure swap) */
export const plazaSpecKey = (who: number): string => { const s = plazaSpecOf(who); return `${s.animal}|${s.colour}|${s.look}|${s.robe ?? '-'}`; };

/** the spec of a real member of GET /v1/me/around (the core DTO carries avatar / avatarLook / avatarRobe / memberColor): null for a legacy (non-animal) avatar, which keeps the kit figure's fallback */
export const aroundSpecOf = (m: CoreAroundMember): AvatarSpec | null => { try { return memberLookOf(m.userId, m).spec; } catch { return null; } };
/** register the around list: `whoOf` maps a member to the plaza's Friend.who (the provider owns the numbering) */
export function registerAround(members: CoreAroundMember[], whoOf: (m: CoreAroundMember, i: number) => number): void { members.forEach((m, i) => registerPlazaSpec(whoOf(m, i), aroundSpecOf(m))); }

/** the live-rider cap for a quality tier index (0 high / 1 mid / 2 low, the meadow's `tier`): `?live=N` wins (QA / tuning), else the shared caps table (high 3 / mid 2 / low 1) */
export function animalCapsFor(tierIdx: number, search: string | null = typeof window !== 'undefined' ? window.location.search : null): { live: number; cards: number } {
  const c = capsFor(tierOfIndex(tierIdx)); const v = search ? new URLSearchParams(search).get('live') : null; const n = v === null || v === '' ? NaN : Number(v);
  return { live: Number.isFinite(n) ? Math.max(0, Math.min(ANIMAL_LIVE_MAX, Math.floor(n))) : c.live, cards: c.cards };
}
