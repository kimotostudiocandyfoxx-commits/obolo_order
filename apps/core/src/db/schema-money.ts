import { bigint, boolean, date, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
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
    /** global order of transactions (migration 0020) */
    ord: bigint('ord', { mode: 'number' }).generatedByDefaultAsIdentity(),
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
  spentGiftTenths: integer('spent_gift_tenths').notNull().default(0),
  spentOperatorTenths: integer('spent_operator_tenths').notNull().default(0),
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

/** mana reserved for a job whose real cost is known at the end (migration 0019); `taken` = what each bucket gave, so the rest goes back to the same buckets */
export const manaHolds = pgTable(
  'mana_holds',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    purpose: text('purpose').notNull(),
    holdKey: text('hold_key').notNull(),
    refType: text('ref_type'),
    refId: text('ref_id'),
    maxTenths: integer('max_tenths').notNull(),
    taken: jsonb('taken').$type<Record<string, number>>().notNull(),
    /** which lots the hold took from, in spend order: [{ id, bucket, t }] (migration 0020) */
    takenLots: jsonb('taken_lots').$type<{ id: string; bucket: string; t: number }[]>().notNull().default([]),
    state: text('state').notNull().default('held'),
    chargedTenths: integer('charged_tenths'),
    costMicroYen: bigint('cost_micro_yen', { mode: 'number' }),
    createdAt: ts('created_at').notNull().defaultNow(),
    finishedAt: ts('finished_at'),
    test: boolean('test').notNull(),
  },
  (t) => [index('mana_holds_open_idx').on(t.userId)],
);

/** a credit of mana that expires (migration 0020): see money/lots.ts */
export const manaLots = pgTable(
  'mana_lots',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    bucket: text('bucket').notNull(),
    kind: text('kind').notNull(),
    source: text('source').notNull(),
    issuedAt: ts('issued_at').notNull(),
    expiresAt: ts('expires_at').notNull(),
    amountTenths: integer('amount_tenths').notNull(),
    remainingTenths: integer('remaining_tenths').notNull(),
    expiredTenths: integer('expired_tenths').notNull().default(0),
    txId: uuid('tx_id').references(() => ledgerTxs.id),
    refType: text('ref_type'),
    refId: text('ref_id'),
    note: text('note'),
    test: boolean('test').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('mana_lots_user_idx').on(t.userId, t.expiresAt)],
);

export const manaCharges = pgTable('mana_charges', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  holdId: uuid('hold_id').notNull().unique().references(() => manaHolds.id),
  purpose: text('purpose').notNull(),
  provider: text('provider'),
  usdMicro: bigint('usd_micro', { mode: 'number' }),
  fxYenPerUsd: numeric('fx_yen_per_usd', { precision: 10, scale: 4 }),
  costMicroYen: bigint('cost_micro_yen', { mode: 'number' }).notNull(),
  feeBps: integer('fee_bps').notNull(),
  marginBps: integer('margin_bps').notNull(),
  uncappedTenths: integer('uncapped_tenths').notNull(),
  chargedTenths: integer('charged_tenths').notNull(),
  capped: boolean('capped').notNull(),
  absorbedMicroYen: bigint('absorbed_micro_yen', { mode: 'number' }).notNull().default(0),
  detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
  test: boolean('test').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id),
    provider: text('provider').notNull(),
    providerSessionId: text('provider_session_id'),
    providerPaymentId: text('provider_payment_id'),
    kind: text('kind').notNull(),
    amountYen: integer('amount_yen').notNull(),
    manaTenths: integer('mana_tenths').notNull(),
    taxRateBps: integer('tax_rate_bps').notNull(),
    taxYen: integer('tax_yen').notNull(),
    status: text('status').notNull().default('created'),
    idempotencyKey: text('idempotency_key').notNull(),
    checkoutUrl: text('checkout_url'),
    livemode: boolean('livemode').notNull(),
    inviteId: uuid('invite_id'),
    receiptNo: text('receipt_no').unique(),
    failureCode: text('failure_code'),
    paidAt: ts('paid_at'),
    refundedAt: ts('refunded_at'),
    refundedYen: integer('refunded_yen').notNull().default(0),
    test: boolean('test').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('orders_user_idx').on(t.userId, t.createdAt)],
);

export const paymentEvents = pgTable('payment_events', {
  id: uuid('id').primaryKey(),
  provider: text('provider').notNull(),
  eventId: text('event_id').notNull(),
  type: text('type').notNull(),
  orderId: uuid('order_id').references(() => orders.id),
  outcome: text('outcome').notNull(),
  test: boolean('test').notNull(),
  receivedAt: ts('received_at').notNull().defaultNow(),
});

/** the tables of 0003 (schema.test.ts compares each with the migrated database); works.create_key is added to schema.ts */
export const moneyTables = { accounts, ledgerTxs, ledgerEntries, makingJobs, costEvents, storageDays, storageBills, renewals, manaHolds, manaCharges, orders, paymentEvents };
/** tables that must hold no test row in the real environment (migrate.ts assertNoTestRows) */
export const MONEY_TEST_TABLES = ['accounts', 'ledger_txs', 'ledger_entries', 'making_jobs', 'cost_events', 'storage_days', 'storage_bills', 'renewals', 'mana_holds', 'mana_charges', 'orders', 'payment_events'] as const;
