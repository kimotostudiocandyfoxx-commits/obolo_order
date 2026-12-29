import { z } from 'zod';
import { MemberColorId } from './user';
import { Head3dDto } from './head';
import { AvatarDto, AvatarLookId, AvatarRobePattern, EarsId, GlassesId, GlassesWear, RobeStyle } from './profile';

/** what a friend looks like (added after the profile build; all nullable, always present): the same fields as GET /v1/users/:id/profile, so the Moon draws a friend without a second request */
export const LookFields = {
  robeStyle: RobeStyle.nullable(),
  avatar: AvatarDto.nullable(),
  glassesId: GlassesId.nullable(),
  glassesWear: GlassesWear.nullable(),
  earsId: EarsId.nullable(),
  /** the look of an animal avatar (Phase D); absent / null = ふつう */
  avatarLook: AvatarLookId.nullable().optional(),
  /** the robe pattern of an animal avatar (migration 0022); absent / null = classic */
  avatarRobe: AvatarRobePattern.nullable().optional(),
  /** the finished face figure (512x768 webp with alpha) and its 256x384 thumb; null until one was generated (stage 2B, backward compatible) */
  figureUrl: z.string().nullable().optional(),
  figureThumbUrl: z.string().nullable().optional(),
  figureVersion: z.number().int().nullable().optional(),
  /** the member's 3D head (stage 3B); null / absent until one exists */
  head3d: Head3dDto.nullable().optional(),
};

/**
 * Chat (milestone MC). Numbers and shapes of the chat API in one place so the server, the tests and the web adapter agree.
 * Rules are signed in DECISIONS #10 / #19: chat only between mutual ダチ (1-1) and group members; retention 400 days (1-1, group),
 * 88 days (Bati chat); a report button; blocking hides both sides.
 */
export const THREAD_TYPES = ['dm', 'group', 'bati'] as const;
export type ThreadType = (typeof THREAD_TYPES)[number];

/** days a message stays visible; derived from time at read, a purge job removes the rows later (no cron needed for visibility) */
export const CHAT_RETENTION_DAYS: Record<ThreadType, number> = { dm: 400, group: 400, bati: 88 };
const DAY_MS = 86_400_000;
export const retentionCutoff = (type: ThreadType, now: Date): Date => new Date(now.getTime() - CHAT_RETENTION_DAYS[type] * DAY_MS);

/** the documented limits (MC-NOTES.md). The server enforces every one of them. */
export const CHAT_LIMITS = {
  textMax: 2000,
  /** the opaque `meta` of a message (expression / mouth data for the 2D image), serialised bytes */
  metaMaxBytes: 2048,
  voiceSecondsMax: 180,
  groupNameMax: 40,
  /** members of a group, creator included */
  groupMembersMax: 30,
  pageDefault: 30,
  pageMax: 88,
  threadsPageMax: 50,
  searchMax: 40,
  previewChars: 80,
  detailMax: 500,
  /** sends per user per rolling 60 s / per rolling 24 h */
  sendPerMinute: 30,
  sendPerDay: 3000,
  groupsPerHour: 10,
  reportsPerDay: 20,
  idemKeyMin: 8,
  idemKeyMax: 64,
} as const;

/** an unread push (rule only, nothing sends it here): at most one per chat per hour (DECISIONS #16, Q14) */
export const NOTIFY_MIN_INTERVAL_MS = 3_600_000;

/** Moon friend ring (MOON-UI): distance from the centre = how recently you last chatted */
export const RING_NEAR_DAYS = 7;
export const RING_MID_DAYS = 30;
export const RING_PAGE_DEFAULT = 12;
export const RING_BANDS = ['near', 'mid', 'far'] as const;
export type RingBand = (typeof RING_BANDS)[number];
/** never chatted (null) = far */
export function ringBandOf(lastChatAt: Date | null, now: Date): RingBand {
  if (!lastChatAt) return 'far';
  const age = now.getTime() - lastChatAt.getTime();
  if (age <= RING_NEAR_DAYS * DAY_MS) return 'near';
  if (age <= RING_MID_DAYS * DAY_MS) return 'mid';
  return 'far';
}

/** a text preview for lists: first line, trimmed, cut on a character boundary (not in the middle of a surrogate pair) */
export function previewOf(text: string | null | undefined): string {
  const first = (text ?? '').split(/\r?\n/)[0].trim();
  const chars = [...first];
  return chars.length > CHAT_LIMITS.previewChars ? `${chars.slice(0, CHAT_LIMITS.previewChars - 1).join('')}…` : first;
}

// --- request bodies -------------------------------------------------------------------------------------------------------------
const textField = z.string().max(CHAT_LIMITS.textMax * 4).transform((s) => s.trim()).refine((s) => [...s].length <= CHAT_LIMITS.textMax, `Text is at most ${CHAT_LIMITS.textMax} characters`);
const metaField = z
  .record(z.string(), z.unknown())
  .refine((m) => new TextEncoder().encode(JSON.stringify(m)).length <= CHAT_LIMITS.metaMaxBytes, `meta is at most ${CHAT_LIMITS.metaMaxBytes} bytes`);

/** POST /v1/threads/:id/messages (with an `Idempotency-Key` header). `meta` is opaque JSON for the web (expression, mouth, mood). */
export const SendMessageBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), text: textField.refine((s) => s.length > 0, 'Text is empty'), meta: metaField.optional() }).strict(),
  z.object({ kind: z.literal('image'), mediaId: z.guid(), text: textField.optional(), meta: metaField.optional() }).strict(),
  z.object({ kind: z.literal('voice'), mediaId: z.guid(), seconds: z.number().int().min(1).max(CHAT_LIMITS.voiceSecondsMax), text: textField.optional(), meta: metaField.optional() }).strict(),
  z.object({ kind: z.literal('work'), workId: z.guid(), text: textField.optional(), meta: metaField.optional() }).strict(),
]);
export type SendMessageBody = z.infer<typeof SendMessageBody>;

export const DmBody = z.object({ friendId: z.guid() }).strict();
export const BatiBody = z.object({ topic: z.string().trim().min(1).max(40).default('main') }).strict();
const groupName = z.string().trim().min(1).max(CHAT_LIMITS.groupNameMax);
export const GroupBody = z.object({ name: groupName, memberIds: z.array(z.guid()).min(1).max(CHAT_LIMITS.groupMembersMax - 1) }).strict();
export const ThreadPatchBody = z.object({ name: groupName }).strict();
export const AddMembersBody = z.object({ userIds: z.array(z.guid()).min(1).max(CHAT_LIMITS.groupMembersMax - 1) }).strict();
export const ReadBody = z.object({ upTo: z.string().regex(/^\d{1,18}$/).optional() }).strict();
export const MuteBody = z.object({ muted: z.boolean() }).strict();
export const REPORT_REASONS = ['spam', 'harassment', 'sexual', 'violence', 'self_harm', 'other'] as const;
export const ReportBody = z
  .object({
    messageId: z.guid().optional(),
    userId: z.guid().optional(),
    reason: z.enum(REPORT_REASONS),
    detail: z.string().trim().max(CHAT_LIMITS.detailMax).optional(),
    alsoBlock: z.boolean().optional(),
  })
  .strict()
  .refine((b) => !!b.messageId !== !!b.userId, 'Name a message or a person');
export const BlockBody = z.object({ userId: z.guid() }).strict();

// --- responses ------------------------------------------------------------------------------------------------------------------
export const ChatMember = z.object({
  userId: z.guid(),
  /** null = a person who left OBOLO (shown as 「いなくなったダチ」) */
  displayName: z.string().nullable(),
  memberColor: MemberColorId.nullable(),
  ...LookFields,
  headVersion: z.number().int().nullable(),
  gone: z.boolean(),
  role: z.enum(['member', 'admin']),
});
export type ChatMember = z.infer<typeof ChatMember>;

export const MessageDto = z.object({
  id: z.guid(),
  /** the opaque ordering cursor (also the value for `before` / `after` / `upTo`) */
  seq: z.string(),
  threadId: z.guid(),
  /** null = Bati or the system */
  senderId: z.guid().nullable(),
  kind: z.enum(['text', 'image', 'voice', 'work', 'system']),
  text: z.string().nullable(),
  media: z.object({ id: z.guid(), url: z.string(), mime: z.string(), kind: z.string() }).nullable(),
  seconds: z.number().int().nullable(),
  workId: z.guid().nullable(),
  /** opaque JSON the web fills (2D image: mouth / expression fields); the server only bounds its size */
  meta: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
  /** a tombstone: the content is gone, the place stays */
  deleted: z.boolean(),
});
export type MessageDto = z.infer<typeof MessageDto>;

export const ThreadSummaryDto = z.object({
  id: z.guid(),
  type: z.enum(THREAD_TYPES),
  /** a group's name; for a 1-1 chat the other person's name; null for a person who left */
  name: z.string().nullable(),
  /** the other members (1-1: one; group / Bati: up to 5, for the cluster of heads) */
  members: z.array(ChatMember).max(5),
  memberCount: z.number().int(),
  lastMessage: z.object({ id: z.guid(), seq: z.string(), senderId: z.guid().nullable(), kind: z.string(), preview: z.string(), createdAt: z.string(), deleted: z.boolean() }).nullable(),
  /** last message time, else the time the thread was made (the sort key) */
  sortAt: z.string(),
  unread: z.number().int().min(0),
  muted: z.boolean(),
  rev: z.string(),
});
export type ThreadSummaryDto = z.infer<typeof ThreadSummaryDto>;

export const ThreadListDto = z.object({
  items: z.array(ThreadSummaryDto),
  nextCursor: z.string().nullable(),
  /** the badge number: unread over all of the viewer's visible threads (ignores the filters) */
  unreadTotal: z.number().int().min(0),
  /** the inbox version: changes whenever anything in the viewer's chats changes (also the ETag) */
  rev: z.string(),
});
export type ThreadListDto = z.infer<typeof ThreadListDto>;

export const ThreadDto = ThreadSummaryDto.extend({
  members: z.array(ChatMember),
  /** the message the viewer has read up to (the client resumes after it; null = nothing read yet) */
  lastReadSeq: z.string().nullable(),
  lastReadMessageId: z.guid().nullable(),
  retentionDays: z.number().int(),
});
export type ThreadDto = z.infer<typeof ThreadDto>;

export const MessagePageDto = z.object({
  /** oldest first inside the page */
  items: z.array(MessageDto),
  /** pass as `before` for older messages; null = the start of the visible history */
  nextBefore: z.string().nullable(),
  /** pass as `after` for newer messages (polling); null = nothing newer yet */
  nextAfter: z.string().nullable(),
  hasMore: z.boolean(),
});
export type MessagePageDto = z.infer<typeof MessagePageDto>;

export const RingFriendDto = z.object({
  userId: z.guid(),
  displayName: z.string(),
  memberColor: MemberColorId.nullable(),
  ...LookFields,
  headVersion: z.number().int().nullable(),
  lastChatAt: z.string().nullable(),
  band: z.enum(RING_BANDS),
  unread: z.number().int().min(0),
  threadId: z.guid().nullable(),
  /** when they became ダチ (the order of friends who never chatted) */
  dachiSince: z.string(),
});
export type RingFriendDto = z.infer<typeof RingFriendDto>;
export const RingDto = z.object({ items: z.array(RingFriendDto), nextCursor: z.string().nullable(), unreadTotal: z.number().int().min(0) });
export type RingDto = z.infer<typeof RingDto>;
