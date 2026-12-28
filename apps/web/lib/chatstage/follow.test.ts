import { describe, expect, it } from 'vitest';
import { FOLLOW_PX, START_FOLLOW, distFromNewest, isPinned, newestTop, onNewLine, onScroll, shouldFollowGrowth } from './follow';

const m = (scrollTop: number, scrollHeight = 2000, clientHeight = 400) => ({ scrollTop, scrollHeight, clientHeight });
describe('follow', () => {
  it('pinned within FOLLOW_PX of the bottom', () => { expect(isPinned(m(1600))).toBe(true); expect(isPinned(m(1600 - FOLLOW_PX))).toBe(true); expect(isPinned(m(1500))).toBe(false); expect(distFromNewest(m(1700))).toBe(0); expect(newestTop(m(0))).toBe(1600); });
  it('a partner line while scrolled back is counted, not followed; mine always follows', () => {
    let s = onScroll(START_FOLLOW, m(500)); expect(s.pinned).toBe(false);
    let r = onNewLine(s, false); expect(r.follow).toBe(false); expect(r.s.unseen).toBe(1); r = onNewLine(r.s, false); expect(r.s.unseen).toBe(2); expect(shouldFollowGrowth(r.s)).toBe(false);
    r = onNewLine(r.s, true); expect(r.follow).toBe(true); expect(r.s).toEqual({ pinned: true, unseen: 0 });
  });
  it('scrolling back to the bottom clears the marker; pinned lines follow', () => {
    const s = onNewLine(onScroll(START_FOLLOW, m(100)), false).s; expect(s.unseen).toBe(1); const b = onScroll(s, m(1599)); expect(b).toEqual({ pinned: true, unseen: 0 });
    expect(onNewLine(START_FOLLOW, false).follow).toBe(true);
  });
});
