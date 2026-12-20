import { bigint, boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './schema';

/**
 * M2 tables (migration 0003_money.sql; hand-written SQL has the CHECKs, triggers and partial indexes). Kept apart from schema.ts so the
 * chat milestone (MC) can add its tables to schema.ts without touching this file. test/schema.test.ts checks columns against the database.
 */
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').references(() => users.id),
    type: text('type').notNull(),
    unit: text('unit').notNull(),
    balance: bigint('balance', { mode: 'number' }).notNull().default(0),
    seq: integer('seq').notNull().default(0),
    lastHash: text('last_hash').notNull(),
    allowNegative: boolean('allow_negative').notNull().default(false),
    test: boolean('test').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('accounts_user_idx').on(t.userId)],
);

export const ledgerTxs = pgTable(
  'ledger_txs',
  {
    id: uuid('id').primaryKey(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    fingerprint: text('fingerprint').notNull(),
    reason: text('reason').notNull(),
    userId: uuid('user_id').references(() => users.id),
    refType: text('ref_type'),
    refId: text('ref_id'),
    meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
    test: boolean('test').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('ledger_txs_user_idx').on(t.userId, t.createdAt)],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').primaryKey(),
    txId: uuid('tx_id').notNull().references(() => ledgerTxs.id),
    accountId: uuid('account_id').notNull().references(() => accounts.id),
    unit: text('unit').notNull(),
    delta: bigint('delta', { mode: 'number' }).notNull(),
    balanceAfter: bigint('balance_after', { mode: 'number' }).notNull(),
    seq: integer('seq').notNull(),
    prevHash: text('prev_hash').notNull(),
    hash: text('hash').notNull(),
    test: boolean('test').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('ledger_entries_tx_idx').on(t.txId)],
);

export const makingJobs = pgTable('making_jobs', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  idempotencyKey: text('idempotency_key').notNull(),
  model: text('model').notNull(),
  units: integer('units').notNull(),
  costMicroYen: bigint('cost_micro_yen', { mode: 'number' }).notNull(),
  priceTenths: integer('price_tenths').notNull(),
  spentMonthlyTenths: integer('spent_monthly_tenths').notNull(),
  spentGemTenths: integer('spent_gem_tenths').notNull(),
  state: text('state').notNull().default('charged'),
  externalRef: text('external_ref'),
  test: boolean('test').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
  finishedAt: ts('finished_at'),
});

export const costEvents = pgTable('cost_events', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  jobId: uuid('job_id').notNull().unique().references(() => makingJobs.id),
  model: text('model').notNull(),
  costMicroYen: bigint('cost_micro_yen', { mode: 'number' }).notNull(),
  priceTenths: integer('price_tenths').notNull(),
  feeBps: integer('fee_bps').notNull(),
  marginBps: integer('margin_bps').notNull(),
  test: boolean('test').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const storageDays = pgTable(
  'storage_days',
  {
    userId: uuid('user_id').notNull().references(() => users.id),
    day: date('day', { mode: 'string' }).notNull(),
    bytes: bigint('bytes', { mode: 'number' }).notNull(),
    test: boolean('test').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export const storageBills = pgTable('storage_bills', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  periodStart: date('period_start', { mode: 'string' }).notNull(),
  periodEnd: date('period_end', { mode: 'string' }).notNull(),
  days: integer('days').notNull(),
  avgBytes: bigint('avg_bytes', { mode: 'number' }).notNull(),
  feeTenths: integer('fee_tenths').notNull(),
  paidTenths: integer('paid_tenths').notNull().default(0),
  graceStartedAt: ts('grace_started_at'),
  test: boolean('test').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const renewals = pgTable(
  'renewals',
  {
    userId: uuid('user_id').notNull().references(() => users.id),
    periodStart: ts('period_start').notNull(),
    periodEnd: ts('period_end').notNull(),
    provider: text('provider').notNull(),
    providerRef: text('provider_ref'),
    grantedTenths: integer('granted_tenths').notNull(),
    expiredTenths: integer('expired_tenths').notNull().default(0),
    storageFeeTenths: integer('storage_fee_tenths').notNull().default(0),
    test: boolean('test').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.periodStart] })],
);

/** the tables of 0003 (schema.test.ts compares each with the migrated database); works.create_key is added to schema.ts */
export const moneyTables = { accounts, ledgerTxs, ledgerEntries, makingJobs, costEvents, storageDays, storageBills, renewals };
/** tables that must hold no test row in the real environment (migrate.ts assertNoTestRows) */
export const MONEY_TEST_TABLES = ['accounts', 'ledger_txs', 'ledger_entries', 'making_jobs', 'cost_events', 'storage_days', 'storage_bills', 'renewals'] as const;
