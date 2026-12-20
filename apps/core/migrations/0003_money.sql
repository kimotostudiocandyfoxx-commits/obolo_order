-- apps/core M2: mana ledger, making cost, storage fee, earnings data model, media/work-create additions (CORE-DESIGN §1, §5, §5a; DECISIONS #6-#8, #12, #14-#16).
-- 0002 belongs to chat (MC). This file depends only on M1 tables. Never edit after applying: add a new numbered file.
-- Units: mana = integer TENTHS ('mana_tenths'); earnings = integer HUNDREDTHS of a yen ('yen_hundredths').
-- Every money row carries `test`: true in the core-test database, false in the real one (the real database must hold none, checked at startup).

-- ---------------------------------------------------------------------------------------------------------------------------------
-- accounts: a per-user balance cache plus the platform's own accounts. The ledger below is the truth; balance/seq/last_hash are
-- updated in the same transaction as the entry that changes them, and the nightly check proves they agree.
CREATE TABLE accounts (
  id             uuid PRIMARY KEY,
  user_id        uuid REFERENCES users(id),
  type           text NOT NULL,
  unit           text NOT NULL,
  balance        bigint NOT NULL DEFAULT 0,
  seq            integer NOT NULL DEFAULT 0,
  last_hash      text NOT NULL DEFAULT '0000000000000000000000000000000000000000000000000000000000000000',
  allow_negative boolean NOT NULL DEFAULT false,
  test           boolean NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT accounts_type_chk CHECK (type IN ('mana_monthly', 'mana_gem', 'earnings', 'platform_mana_issuer', 'platform_mana_sink', 'platform_yen_clearing', 'platform_yen_fee')),
  CONSTRAINT accounts_unit_chk CHECK (unit IN ('mana_tenths', 'yen_hundredths')),
  CONSTRAINT accounts_unit_type_chk CHECK (
    (type IN ('mana_monthly', 'mana_gem', 'platform_mana_issuer', 'platform_mana_sink') AND unit = 'mana_tenths')
    OR (type IN ('earnings', 'platform_yen_clearing', 'platform_yen_fee') AND unit = 'yen_hundredths')),
  -- a user's accounts belong to a user; the platform's do not
  CONSTRAINT accounts_owner_chk CHECK ((user_id IS NULL) = (type LIKE 'platform\_%')),
  -- balance never negative, except the platform's issuing/clearing accounts (they are the other side of money coming in)
  CONSTRAINT accounts_balance_chk CHECK (allow_negative OR balance >= 0),
  CONSTRAINT accounts_negative_only_platform_chk CHECK (NOT allow_negative OR user_id IS NULL),
  CONSTRAINT accounts_seq_chk CHECK (seq >= 0)
);
CREATE UNIQUE INDEX accounts_user_type_uq ON accounts (user_id, type) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX accounts_platform_type_uq ON accounts (type) WHERE user_id IS NULL;

-- one row per business transaction (the idempotency key lives here); its entries sum to zero per unit
CREATE TABLE ledger_txs (
  id              uuid PRIMARY KEY,
  idempotency_key text NOT NULL UNIQUE,
  fingerprint     text NOT NULL,
  reason          text NOT NULL,
  user_id         uuid REFERENCES users(id),
  ref_type        text,
  ref_id          text,
  meta            jsonb NOT NULL DEFAULT '{}'::jsonb,
  test            boolean NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ledger_txs_reason_chk CHECK (reason IN (
    'monthly_grant', 'gem_purchase', 'test_grant', 'making', 'making_refund', 'storage', 'expiry_reset',
    'work_purchase', 'work_sale', 'work_fee', 'refund', 'seller_leaves', 'payout'))
);
CREATE INDEX ledger_txs_user_idx ON ledger_txs (user_id, created_at);

CREATE TABLE ledger_entries (
  id            uuid PRIMARY KEY,
  tx_id         uuid NOT NULL REFERENCES ledger_txs(id),
  account_id    uuid NOT NULL REFERENCES accounts(id),
  unit          text NOT NULL,
  delta         bigint NOT NULL,
  balance_after bigint NOT NULL,
  seq           integer NOT NULL,
  prev_hash     text NOT NULL,
  hash          text NOT NULL,
  test          boolean NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ledger_entries_delta_chk CHECK (delta <> 0),
  CONSTRAINT ledger_entries_seq_chk CHECK (seq >= 1),
  CONSTRAINT ledger_entries_unit_chk CHECK (unit IN ('mana_tenths', 'yen_hundredths')),
  CONSTRAINT ledger_entries_account_seq_uq UNIQUE (account_id, seq),
  CONSTRAINT ledger_entries_tx_account_uq UNIQUE (tx_id, account_id)
);
CREATE INDEX ledger_entries_tx_idx ON ledger_entries (tx_id);

-- append-only: no UPDATE, no DELETE, no TRUNCATE on the ledger. A fix is a new transaction (a reversal).
CREATE FUNCTION ledger_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ledger is append-only (% on %)', TG_OP, TG_TABLE_NAME;
END;
$$;
CREATE TRIGGER ledger_txs_append_only     BEFORE UPDATE OR DELETE ON ledger_txs     FOR EACH ROW EXECUTE FUNCTION ledger_append_only();
CREATE TRIGGER ledger_entries_append_only BEFORE UPDATE OR DELETE ON ledger_entries FOR EACH ROW EXECUTE FUNCTION ledger_append_only();
CREATE TRIGGER ledger_txs_no_truncate     BEFORE TRUNCATE ON ledger_txs     FOR EACH STATEMENT EXECUTE FUNCTION ledger_append_only();
CREATE TRIGGER ledger_entries_no_truncate BEFORE TRUNCATE ON ledger_entries FOR EACH STATEMENT EXECUTE FUNCTION ledger_append_only();

-- ---------------------------------------------------------------------------------------------------------------------------------
-- making: one job per paid making (charged up front, refunded on failure, cost recorded on completion)
CREATE TABLE making_jobs (
  id                    uuid PRIMARY KEY,
  user_id               uuid NOT NULL REFERENCES users(id),
  idempotency_key       text NOT NULL,
  model                 text NOT NULL,
  units                 integer NOT NULL,
  cost_micro_yen        bigint NOT NULL,
  price_tenths          integer NOT NULL,
  spent_monthly_tenths  integer NOT NULL,
  spent_gem_tenths      integer NOT NULL,
  state                 text NOT NULL DEFAULT 'charged',
  external_ref          text,
  test                  boolean NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),
  finished_at           timestamptz,
  CONSTRAINT making_jobs_state_chk CHECK (state IN ('charged', 'done', 'refunded')),
  CONSTRAINT making_jobs_units_chk CHECK (units >= 1 AND units <= 100000),
  CONSTRAINT making_jobs_price_chk CHECK (price_tenths >= 1 AND spent_monthly_tenths >= 0 AND spent_gem_tenths >= 0 AND spent_monthly_tenths + spent_gem_tenths = price_tenths),
  CONSTRAINT making_jobs_key_uq UNIQUE (user_id, idempotency_key)
);

-- audit for the 8% rule: what the making cost us and what we charged (one row per finished making)
CREATE TABLE cost_events (
  id              uuid PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users(id),
  job_id          uuid NOT NULL UNIQUE REFERENCES making_jobs(id),
  model           text NOT NULL,
  cost_micro_yen  bigint NOT NULL,
  price_tenths    integer NOT NULL,
  fee_bps         integer NOT NULL,
  margin_bps      integer NOT NULL,
  test            boolean NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- storage fee: daily snapshot of billable bytes, one bill per closed period, the 30-day grace is recorded on the bill
CREATE TABLE storage_days (
  user_id uuid NOT NULL REFERENCES users(id),
  day     date NOT NULL,
  bytes   bigint NOT NULL,
  test    boolean NOT NULL,
  PRIMARY KEY (user_id, day),
  CONSTRAINT storage_days_bytes_chk CHECK (bytes >= 0)
);

CREATE TABLE storage_bills (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users(id),
  period_start     date NOT NULL,
  period_end       date NOT NULL,
  days             integer NOT NULL,
  avg_bytes        bigint NOT NULL,
  fee_tenths       integer NOT NULL,
  paid_tenths      integer NOT NULL DEFAULT 0,
  -- set when the bill could not be paid in full; nothing is ever deleted by the system (the owner decides after the grace)
  grace_started_at timestamptz,
  test             boolean NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT storage_bills_period_uq UNIQUE (user_id, period_start),
  CONSTRAINT storage_bills_paid_chk CHECK (paid_tenths >= 0 AND paid_tenths <= fee_tenths),
  CONSTRAINT storage_bills_days_chk CHECK (days >= 1 AND period_end > period_start)
);
CREATE INDEX storage_bills_open_idx ON storage_bills (user_id) WHERE paid_tenths < fee_tenths;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- subscription renewals (the later payment code calls renewSubscription; the test environment has a test-only grant endpoint)
CREATE TABLE renewals (
  user_id             uuid NOT NULL REFERENCES users(id),
  period_start        timestamptz NOT NULL,
  period_end          timestamptz NOT NULL,
  provider            text NOT NULL,
  provider_ref        text,
  granted_tenths      integer NOT NULL,
  expired_tenths      integer NOT NULL DEFAULT 0,
  storage_fee_tenths  integer NOT NULL DEFAULT 0,
  test                boolean NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, period_start),
  CONSTRAINT renewals_period_chk CHECK (period_end > period_start),
  CONSTRAINT renewals_provider_chk CHECK (provider IN ('test', 'stripe', 'komoju'))
);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- work create: a client key makes "create" safe to retry; media is stored once per (owner, sha256) at the service level
ALTER TABLE works ADD COLUMN create_key text;
CREATE UNIQUE INDEX works_owner_create_key_uq ON works (owner_id, create_key) WHERE create_key IS NOT NULL;
