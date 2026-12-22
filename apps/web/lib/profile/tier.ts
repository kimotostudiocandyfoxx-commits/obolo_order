/**
 * Age tiers, mirrored from packages/core-types/src/profile.ts (the server's own copy; the web app does not depend on that package, so the pure rules are copied
 * here and the test below pins the borders; keep them equal). Contract: design/spec/moon-core/PROFILE-CONTRACT.md.
 * Input is birth YEAR + MONTH only; the person counts as born on the LAST day of the month (the safe side: never older than they may be).
 *   elementary 6-12  Moon only, mask / animal      junior_high 13-15  planets, mask / animal
 *   high_school 16-17  face allowed (flags permitting), purchases need a guardian      adult 18+  all
 */
export type AgeTier = 'elementary' | 'junior_high' | 'high_school' | 'adult';
export const AGE_TIERS: readonly AgeTier[] = ['elementary', 'junior_high', 'high_school', 'adult'];
export const MIN_AGE = 6;
export const MAX_AGE = 110;

export type TierRules = { planets: boolean; facePhoto: boolean; purchaseNeedsGuardian: boolean };
export const TIER_RULES: Record<AgeTier, TierRules> = {
  elementary: { planets: false, facePhoto: false, purchaseNeedsGuardian: true },
  junior_high: { planets: true, facePhoto: false, purchaseNeedsGuardian: true },
  high_school: { planets: true, facePhoto: true, purchaseNeedsGuardian: true },
  adult: { planets: true, facePhoto: true, purchaseNeedsGuardian: false },
};
export const rulesOf = (t: AgeTier): TierRules => TIER_RULES[t];

export function ageFromYearMonth(year: number, month: number, now: Date): number {
  return now.getUTCFullYear() - year - (now.getUTCMonth() + 1 <= month ? 1 : 0);
}
export function ageTierOf(age: number): AgeTier { return age < 13 ? 'elementary' : age < 16 ? 'junior_high' : age < 18 ? 'high_school' : 'adult'; }

export type BirthCheck = { ok: true; tier: AgeTier; age: number } | { ok: false; reason: 'missing' | 'month' | 'birth_future' | 'birth_too_young' | 'birth_too_old' };
export function tierFromBirth(year: number | null | undefined, month: number | null | undefined, now: Date = new Date()): BirthCheck {
  if (!Number.isInteger(year) || !Number.isInteger(month)) return { ok: false, reason: 'missing' };
  const y = year as number, mo = month as number;
  if (mo < 1 || mo > 12 || y < 1900 || y > 2100) return { ok: false, reason: 'month' };
  if (y * 12 + (mo - 1) > now.getUTCFullYear() * 12 + now.getUTCMonth()) return { ok: false, reason: 'birth_future' };
  const age = ageFromYearMonth(y, mo, now);
  if (age < MIN_AGE) return { ok: false, reason: 'birth_too_young' };
  if (age > MAX_AGE) return { ok: false, reason: 'birth_too_old' };
  return { ok: true, tier: ageTierOf(age), age };
}

/** the years the picker offers, newest first (6 years old .. 40) */
export function birthYears(now: Date = new Date()): number[] {
  const ny = now.getUTCFullYear(), out: number[] = [];
  for (let y = ny - MIN_AGE; y >= ny - 40; y--) out.push(y);
  return out;
}
