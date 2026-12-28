// Chat stage: the conversation area's scroll rules (the old chat's: auto-follow the newest line only while you are at the bottom; scrolled back = never yank, a small marker counts what is new). Pure.
export const FOLLOW_PX = 48;
export type Scroll = { scrollTop: number; scrollHeight: number; clientHeight: number };
export const distFromNewest = (m: Scroll): number => Math.max(0, m.scrollHeight - m.clientHeight - m.scrollTop);
export const isPinned = (m: Scroll): boolean => distFromNewest(m) <= FOLLOW_PX;
export type FollowState = { pinned: boolean; unseen: number };
export const START_FOLLOW: FollowState = { pinned: true, unseen: 0 };
/** a scroll event: back at the bottom clears the marker */
export const onScroll = (s: FollowState, m: Scroll): FollowState => { const p = isPinned(m); return p ? (s.pinned && s.unseen === 0 ? s : { pinned: true, unseen: 0 }) : s.pinned ? { ...s, pinned: false } : s; };
/** a NEW line was added: your own line always follows (you just spoke); a partner's line follows only while pinned, else it is counted */
export const onNewLine = (s: FollowState, mine: boolean): { s: FollowState; follow: boolean } => (mine || s.pinned ? { s: { pinned: true, unseen: 0 }, follow: true } : { s: { ...s, unseen: s.unseen + 1 }, follow: false });
/** the live line grew (typewriter) or an image loaded: follow only while pinned */
export const shouldFollowGrowth = (s: FollowState): boolean => s.pinned;
/** the scrollTop that shows the newest line */
export const newestTop = (m: Scroll): number => Math.max(0, m.scrollHeight - m.clientHeight);
