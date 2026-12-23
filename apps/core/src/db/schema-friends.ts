import { boolean, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './schema';

const ts = (n: string) => timestamp(n, { withTimezone: true, mode: 'date' });

/** one-time friend codes (migration 0016): only the HMAC of the code is stored */
export const friendCodes = pgTable(
  'friend_codes',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id').notNull().references(() => users.id),
    codeHash: text('code_hash').notNull().unique(),
    createdAt: ts('created_at').notNull(),
    expiresAt: ts('expires_at').notNull(),
    usedAt: ts('used_at'),
    usedBy: uuid('used_by').references(() => users.id),
    test: boolean('test').notNull(),
  },
  (t) => [index('friend_codes_owner_idx').on(t.ownerId, t.createdAt)],
);
