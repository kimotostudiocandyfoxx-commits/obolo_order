import { z } from 'zod';
import type { TalkLook } from './talk';

/**
 * client 2026-12-08 — グループの会話: a talk among ダチ (up to GROUP_MAX_MEMBERS people, the maker included). Its messages
 * are the ダチ talk's (dachi_messages with a group_id: voice — cleaned on the device, Scribe's words as the caption —,
 * words, works, 📎 files), heard in the same stage; the speaker is spotlighted. Everyone can invite their own ダチ and
 * leave; the 管理者 (the maker, and whoever they make one) can also rename it and take someone out. A person you
 * blocked (or who blocked you) is never seen there: their lines are left out for you, and you for them.
 */
export const GROUP_MAX_MEMBERS = 8;
export const GROUP_NAME_MAX = 20;
/** the most unheard lines a group plays in a row when it is opened (older unheard ones are shown, not played) */
export const GROUP_PLAY_MAX = 6;

const Uuid = z.string().uuid();
const Name = z.string().trim().min(1).max(GROUP_NAME_MAX);

/** POST /dachi/groups: the name and the ダチ asked in (you are in it already) */
export const CreateGroupBody = z.object({
  name: Name,
  memberIds: z.array(Uuid).min(1).max(GROUP_MAX_MEMBERS - 1),
});
export type CreateGroupBody = z.infer<typeof CreateGroupBody>;

/** PATCH /dachi/groups/:id — 管理者 only: a new name, or someone made (or no longer) a 管理者 */
export const UpdateGroupBody = z
  .object({
    name: Name.optional(),
    admin: z.object({ userId: Uuid, on: z.boolean() }).optional(),
  })
  .refine((b) => b.name !== undefined || b.admin !== undefined, { message: 'nothing to change' });
export type UpdateGroupBody = z.infer<typeof UpdateGroupBody>;

/** POST /dachi/groups/:id/members — any member asks in their own ダチ */
export const InviteGroupBody = z.object({ userIds: z.array(Uuid).min(1).max(GROUP_MAX_MEMBERS - 1) });
export type InviteGroupBody = z.infer<typeof InviteGroupBody>;

/** PUT /dachi/groups/:id/mute — this group's notifications off for you (the talk itself stays) */
export const MuteGroupBody = z.object({ muted: z.boolean() });
export type MuteGroupBody = z.infer<typeof MuteGroupBody>;

export interface DachiGroupMember {
  id: string;
  name: string;
  pic: string | null;
  /** their look in the talk (as in a ダチ talk) */
  talk?: TalkLook | null;
  admin: boolean;
  /** this is you */
  me: boolean;
  /** one of your ダチ (only they can be shown a profile peek with 〔ダチになる〕 left out); others are a friend's friend */
  dachi: boolean;
}

export interface DachiGroupView {
  id: string;
  name: string;
  /** everyone in it now, the 管理者 first, then in the order they came in (blocked people left out for you) */
  members: DachiGroupMember[];
  /** how many lines arrived that you have not heard */
  unread: number;
  lastAt: string | null;
  preview: { text: string; fromMe: boolean; who: string } | null;
  muted: boolean;
  /** you are a 管理者 here */
  admin: boolean;
  createdAt: string;
}

/** a member may ask in at most this many more */
export const groupRoom = (count: number) => Math.max(0, GROUP_MAX_MEMBERS - count);

/**
 * who becomes 管理者 when the last one leaves: the member who came in first (ties: the smaller id). null = nobody left.
 */
export function nextAdmin<T extends { userId: string; admin: boolean; joinedAt: Date }>(left: readonly T[]): T | null {
  if (!left.length || left.some((m) => m.admin)) return null;
  return [...left].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || a.userId.localeCompare(b.userId))[0];
}

/**
 * Opening a group with many unheard lines: they are heard in the order they came, the newest GROUP_PLAY_MAX of them (the
 * ones before are shown, not played — a long absence is not a minute of voices); yours are never played. Returns the
 * ids to play, in order.
 */
export function groupPlayOrder<T extends { id: string; fromMe: boolean; read?: boolean; createdAt: string }>(lines: readonly T[], max = GROUP_PLAY_MAX): string[] {
  const unheard = [...lines].filter((l) => !l.fromMe && l.read === false).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return unheard.slice(-max).map((l) => l.id);
}

/** the group's mark when it has no picture: the first members' minis around a lantern (at most 5 faces) */
export const groupFaces = <T extends { me: boolean }>(members: readonly T[], n = 5): T[] => [...members.filter((m) => !m.me), ...members.filter((m) => m.me)].slice(0, n);
