/**
 * Production paths of the member-facing and owner-facing pages the core serves (stage 5C). They live here so the front-door cutover can move them in ONE place.
 * None of them clashes with the old app's routes (/terms, /privacy, /tokushoho, /settings, /admin stay untouched).
 */
export const CORE_PATHS = {
  login: '/login',
  account: '/account',
  admin: '/core-admin',
  terms: '/terms-core',
  privacy: '/privacy-core',
  notice: '/notice-core',
  recover: '/recover-core',
} as const;
