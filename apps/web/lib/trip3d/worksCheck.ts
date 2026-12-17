import { freshWorks, type Member } from './works';
/** how many butterflies a visited member's tree shows outside (their fresh works, at most 8) */
export const homeHostCheck = (m: Member, now = Date.now()) => Math.min(8, freshWorks(m, now).length);
