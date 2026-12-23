import { sql } from 'drizzle-orm';
import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { media, users, works } from './schema';

/**
 * Chat tables (milestone MC). The SQL is migrations/0002_chat.sql (hand-written); test/chat.schema.test.ts checks this file and the
 * migrated database agree. Kept apart from schema.ts so the chat and the money work never edit the same file.
 */
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const rev = () => bigint('rev', { mode: 'number' }).notNull().default(sql`nextval('chat_rev_seq')`);

export const threads = pgTable(
  'threads',
  {
    id: uuid('id').primaryKey(),
    type: text('type').notNull(),
    name: text('name'),
    pairKey: text('pair_key').unique(),
    batiUserId: uuid('bati_user_id').references(() => users.id),
    batiTopic: text('bati_topic'),
    createdBy: uuid('created_by').references(() => users.id),
    lastMessageId: uuid('last_message_id'),
    lastMessageAt: ts('last_message_at'),
    deletedAt: ts('deleted_at'),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('threads_created_by_idx').on(t.createdBy, t.createdAt)],
);

export const threadMembers = pgTable(
  'thread_members',
  {
    threadId: uuid('thread_id').notNull().references(() => threads.id),
    userId: uuid('user_id').notNull().references(() => users.id),
    role: text('role').notNull().default('member'),
    muted: boolean('muted').notNull().default(false),
    joinedAt: ts('joined_at').notNull().defaultNow(),
    leftAt: ts('left_at'),
    lastReadSeq: bigint('last_read_seq', { mode: 'number' }).notNull().default(0),
    lastReadMessageId: uuid('last_read_message_id'),
    unreadCount: integer('unread_count').notNull().default(0),
    lastNotifiedAt: ts('last_notified_at'),
    rev: rev(),
    test: boolean('test').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.threadId, t.userId] }), index('thread_members_user_idx').on(t.userId, t.rev)],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey(),
    seq: bigint('seq', { mode: 'number' }).notNull().unique().generatedAlwaysAsIdentity(),
    threadId: uuid('thread_id').notNull().references(() => threads.id),
    senderId: uuid('sender_id').references(() => users.id),
    kind: text('kind').notNull(),
    text: text('text'),
    mediaId: uuid('media_id').references(() => media.id, { onDelete: 'set null' }),
    seconds: integer('seconds'),
    workId: uuid('work_id').references(() => works.id, { onDelete: 'set null' }),
    meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
    idemKey: text('idem_key'),
    idemHash: text('idem_hash'),
    deletedAt: ts('deleted_at'),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('messages_thread_seq_idx').on(t.threadId, t.seq)],
);

export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey(),
    reporterId: uuid('reporter_id').references(() => users.id),
    targetUserId: uuid('target_user_id').references(() => users.id),
    threadId: uuid('thread_id').references(() => threads.id, { onDelete: 'set null' }),
    messageId: uuid('message_id').references(() => messages.id, { onDelete: 'set null' }),
    /** a reported work (migration 0018) */
    workId: uuid('work_id').references(() => works.id, { onDelete: 'set null' }),
    reason: text('reason').notNull(),
    detail: text('detail'),
    state: text('state').notNull().default('open'),
    resolvedAt: ts('resolved_at'),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('reports_state_idx').on(t.state, t.createdAt)],
);

export const chatTables = { threads, threadMembers, messages, reports };
