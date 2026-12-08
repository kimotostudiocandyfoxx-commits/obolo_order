/**
 * client 2026-12-08 — グループの会話: a group's talk goes through the same talk (DachiThread, the API's ダチ calls) as a
 * talk of two, its thread id being `g:<group id>`.
 */
export const GROUP_PREFIX = 'g:';
export const isGroupThread = (thread: string | null | undefined): thread is string => !!thread && thread.startsWith(GROUP_PREFIX);
export const groupThreadId = (groupId: string) => `${GROUP_PREFIX}${groupId}`;
export const groupIdOf = (thread: string) => (isGroupThread(thread) ? thread.slice(GROUP_PREFIX.length) : thread);
/** the API path of a talk: a group's, or a person's / a character's */
export const talkPath = (thread: string) => (isGroupThread(thread) ? `/dachi/groups/${encodeURIComponent(groupIdOf(thread))}` : `/dachi/threads/${encodeURIComponent(thread)}`);
