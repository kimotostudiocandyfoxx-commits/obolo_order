import { boolean, index, integer, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { media, users, works } from './schema';
import { messages } from './schema-chat';

/** Bluena (migration 0012) and placements (migration 0013), stage 3A. Kept apart from schema.ts so the stages never edit the same file. */
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const collects = pgTable(
  'collects',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    workId: uuid('work_id').references(() => works.id),
    sourceMessageId: uuid('source_message_id').references(() => messages.id, { onDelete: 'set null' }),
    mediaId: uuid('media_id').references(() => media.id),
    authorId: uuid('author_id').references(() => users.id),
    kind: text('kind').notNull(),
    title: text('title').notNull().default(''),
    planet: text('planet'),
    collectedAt: ts('collected_at').notNull().defaultNow(),
    createKey: text('create_key'),
    test: boolean('test').notNull().default(false),
  },
  (t) => [index('collects_user_at_idx').on(t.userId, t.collectedAt)],
);

export const collectFolders = pgTable(
  'collect_folders',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    title: text('title').notNull(),
    position: integer('position').notNull(),
    version: integer('version').notNull().default(1),
    createKey: text('create_key'),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('collect_folders_user_idx').on(t.userId, t.position)],
);

export const collectLists = pgTable('collect_lists', {
  userId: uuid('user_id').primaryKey().references(() => users.id),
  version: integer('version').notNull().default(1),
  test: boolean('test').notNull().default(false),
});

export const collectFolderItems = pgTable(
  'collect_folder_items',
  {
    id: uuid('id').primaryKey(),
    folderId: uuid('folder_id').notNull().references(() => collectFolders.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    workId: uuid('work_id').references(() => works.id),
    collectId: uuid('collect_id').references(() => collects.id, { onDelete: 'cascade' }),
    addedAt: ts('added_at').notNull().defaultNow(),
    test: boolean('test').notNull().default(false),
  },
  (t) => [index('collect_folder_items_pos_idx').on(t.folderId, t.position)],
);

export const placements = pgTable('placements', {
  userId: uuid('user_id').notNull().references(() => users.id),
  spot: text('spot').notNull(),
  item: text('item').notNull(),
  rot: smallint('rot').notNull().default(0),
  placedAt: ts('placed_at').notNull().defaultNow(),
  test: boolean('test').notNull().default(false),
});
export const placementState = pgTable('placement_state', {
  userId: uuid('user_id').primaryKey().references(() => users.id),
  version: integer('version').notNull().default(1),
  test: boolean('test').notNull().default(false),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const collectTables = { collects, collectFolders, collectLists, collectFolderItems };
export const placementTables = { placements, placementState };

/** Saturn Phase 1 (migration 0024): the viewer's followed genres (推し, at most 8) and the voices heard / skipped (no counts, no ranking) */
export const saturnOshiGenres = pgTable(
  'saturn_oshi_genres',
  {
    userId: uuid('user_id').notNull().references(() => users.id),
    genre: text('genre').notNull(),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.genre] })],
);
export const saturnSeen = pgTable(
  'saturn_seen',
  {
    userId: uuid('user_id').notNull().references(() => users.id),
    workId: uuid('work_id').notNull().references(() => works.id),
    action: text('action').notNull(),
    test: boolean('test').notNull().default(false),
    seenAt: ts('seen_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.workId] }), index('saturn_seen_at_idx').on(t.seenAt)],
);
export const saturnTables = { saturnOshiGenres, saturnSeen };

/** person oshi (migration 0025): `userId` follows `oshiId` (one direction; the followed member is never told and has no count) */
export const memberOshi = pgTable(
  'member_oshi',
  {
    userId: uuid('user_id').notNull().references(() => users.id),
    oshiId: uuid('oshi_id').notNull().references(() => users.id),
    test: boolean('test').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.oshiId] }), index('member_oshi_oshi_idx').on(t.oshiId), index('member_oshi_user_new_idx').on(t.userId, t.createdAt.desc(), t.oshiId.desc())],
);
