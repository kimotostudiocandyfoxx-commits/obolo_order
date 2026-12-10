/**
 * Story plan WP0 (2026-12-10): days 4–6 were one file (days456.ts); split so the day packages own their own day. The shared
 * helpers live here; days456.ts re-exports everything as before.
 */
export * from './days456Kit';
export { DAY4_LIGHT } from './day4Light';
export { DAY5_LIGHT } from './day5Light';
export { DAY6_LIGHT } from './day6Light';
