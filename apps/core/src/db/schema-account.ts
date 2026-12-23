import { boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './schema';

/** Stage 5C (migration 0018): member re-confirmation codes, lost-e-mail recovery, admin audit. Kept apart so the stages never edit the same file. */
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const accountCodes = pgTable(
  'account_codes',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    purpose: text('purpose').notNull(),
    targetHash: text('target_hash').notNull(),
    targetHint: text('target_hint'),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    createdAt: ts('created_at').notNull(),
    expiresAt: ts('expires_at').notNull(),
    consumedAt: ts('consumed_at'),
    test: boolean('test').notNull(),
  },
  (t) => [index('account_codes_user_idx').on(t.userId, t.purpose, t.createdAt)],
);

export const emailRecoveries = pgTable(
  'email_recoveries',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    oldHint: text('old_hint'),
    newHash: text('new_hash').notNull(),
    newHint: text('new_hint'),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    state: text('state').notNull().default('pending'),
    ipHash: text('ip_hash'),
    createdAt: ts('created_at').notNull(),
    expiresAt: ts('expires_at').notNull(),
    verifiedAt: ts('verified_at'),
    decidedAt: ts('decided_at'),
    test: boolean('test').notNull(),
  },
  (t) => [index('email_recoveries_state_idx').on(t.state, t.createdAt)],
);

export const adminAudit = pgTable(
  'admin_audit',
  {
    id: uuid('id').primaryKey(),
    at: ts('at').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
    ipHash: text('ip_hash'),
    test: boolean('test').notNull(),
  },
  (t) => [index('admin_audit_at_idx').on(t.at)],
);

export const accountTables = { accountCodes, emailRecoveries, adminAudit };
