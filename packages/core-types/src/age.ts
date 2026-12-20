/**
 * Age band from a birth YEAR only (CORE-DESIGN §6; all legal-review items). With only a year the real age is one of two values, so the
 * band uses the LOWER possible age (the safe side): never treat someone as older than they may be. `ageClass` is never sent to clients.
 */
export type AgeBand = 'u15' | '15-17' | '18+';
export function ageBandOf(birthYear: number | null | undefined, now: Date = new Date()): AgeBand | null {
  if (birthYear == null || !Number.isInteger(birthYear)) return null;
  const minAge = now.getUTCFullYear() - birthYear - 1;
  if (minAge < 15) return 'u15';
  if (minAge < 18) return '15-17';
  return '18+';
}
