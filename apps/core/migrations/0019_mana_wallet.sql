-- apps/core stage 6A: mana wallet (gift / operator buckets, holds + capped settlement), funded invites, orders for payments.
-- Never edit after applying. Units stay integer TENTHS of a mana; yen costs are recorded beside the mana in micro-yen so margins are auditable.

-- ---------------------------------------------------------------------------------------------------------------------------------
-- new account types: mana_gift (mana that arrived with an invite), mana_operator (free mana the operator issues), platform_mana_hold (what is reserved by open holds)
ALTER TABLE accounts DROP CONSTRAINT accounts_type_chk;
ALTER TABLE accounts ADD CONSTRAINT accounts_type_chk CHECK (type IN ('mana_monthly', 'mana_gem', 'mana_gift', 'mana_operator', 'earnings', 'platform_mana_issuer', 'platform_mana_sink', 'platform_mana_hold', 'platform_yen_clearing', 'platform_yen_fee'));
ALTER TABLE accounts DROP CONSTRAINT accounts_unit_type_chk;
ALTER TABLE accounts ADD CONSTRAINT accounts_unit_type_chk CHECK (
  (type IN ('mana_monthly', 'mana_gem', 'mana_gift', 'mana_operator', 'platform_mana_issuer', 'platform_mana_sink', 'platform_mana_hold') AND unit = 'mana_tenths')
  OR (type IN ('earnings', 'platform_yen_clearing', 'platform_yen_fee') AND unit = 'yen_hundredths'));

ALTER TABLE ledger_txs DROP CONSTRAINT ledger_txs_reason_chk;
ALTER TABLE ledger_txs ADD CONSTRAINT ledger_txs_reason_chk CHECK (reason IN (
  'monthly_grant', 'gem_purchase', 'test_grant', 'making', 'making_refund', 'storage', 'expiry_reset',
  'work_purchase', 'work_sale', 'work_fee', 'refund', 'seller_leaves', 'payout',
  'invite_gift', 'operator_grant', 'hold', 'hold_release', 'settle', 'order_refund'));

-- a making can now be paid from any bucket
ALTER TABLE making_jobs ADD COLUMN spent_gift_tenths integer NOT NULL DEFAULT 0;
ALTER TABLE making_jobs ADD COLUMN spent_operator_tenths integer NOT NULL DEFAULT 0;
ALTER TABLE making_jobs DROP CONSTRAINT making_jobs_price_chk;
ALTER TABLE making_jobs ADD CONSTRAINT making_jobs_price_chk CHECK (price_tenths >= 1 AND spent_monthly_tenths >= 0 AND spent_gem_tenths >= 0 AND spent_gift_tenths >= 0 AND spent_operator_tenths >= 0
  AND spent_monthly_tenths + spent_gem_tenths + spent_gift_tenths + spent_operator_tenths = price_tenths);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- holds: mana reserved for a job whose real cost is only known at the end (avatar parts, later Bati talk / make). The reserved mana sits in
-- platform_mana_hold; settle moves the charged part to the sink and gives the rest back to the buckets it came from. One row per hold.
CREATE TABLE mana_holds (
  id             uuid PRIMARY KEY,
  user_id        uuid NOT NULL REFERENCES users(id),
  purpose        text NOT NULL,
  hold_key       text NOT NULL,
  ref_type       text,
  ref_id         text,
  max_tenths     integer NOT NULL,
  taken          jsonb NOT NULL,
  state          text NOT NULL DEFAULT 'held',
  charged_tenths integer,
  cost_micro_yen bigint,
  created_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz,
  test           boolean NOT NULL,
  CONSTRAINT mana_holds_state_chk CHECK (state IN ('held', 'settled', 'released')),
  CONSTRAINT mana_holds_max_chk CHECK (max_tenths >= 1),
  CONSTRAINT mana_holds_charged_chk CHECK (charged_tenths IS NULL OR (charged_tenths >= 0 AND charged_tenths <= max_tenths)),
  CONSTRAINT mana_holds_key_uq UNIQUE (user_id, hold_key)
);
CREATE INDEX mana_holds_open_idx ON mana_holds (user_id) WHERE state = 'held';

-- one row per settled / released hold: the audit of cost, FX and margin (actual provider cost in USD micro-units when known, FX, yen, rule, mana charged)
CREATE TABLE mana_charges (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users(id),
  hold_id          uuid NOT NULL UNIQUE REFERENCES mana_holds(id),
  purpose          text NOT NULL,
  provider         text,
  usd_micro        bigint,
  fx_yen_per_usd   numeric(10, 4),
  cost_micro_yen   bigint NOT NULL,
  fee_bps          integer NOT NULL,
  margin_bps       integer NOT NULL,
  uncapped_tenths  integer NOT NULL,
  charged_tenths   integer NOT NULL,
  capped           boolean NOT NULL,
  absorbed_micro_yen bigint NOT NULL DEFAULT 0,
  detail           jsonb NOT NULL DEFAULT '{}'::jsonb,
  test             boolean NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mana_charges_nonneg_chk CHECK (cost_micro_yen >= 0 AND charged_tenths >= 0 AND uncapped_tenths >= 0 AND absorbed_micro_yen >= 0)
);

-- ---------------------------------------------------------------------------------------------------------------------------------
-- invites carry mana: credited to the new member's gift bucket in the same transaction that claims the invite
ALTER TABLE invites ADD COLUMN mana_tenths integer NOT NULL DEFAULT 0;
ALTER TABLE invites ADD COLUMN funding text NOT NULL DEFAULT 'none';
ALTER TABLE invites ADD COLUMN funded_at timestamptz;
ALTER TABLE invites ADD COLUMN order_id uuid;
ALTER TABLE invites ADD COLUMN inviter_id uuid REFERENCES users(id);
ALTER TABLE invites ADD COLUMN minted_by text;
UPDATE invites SET funded_at = created_at;
ALTER TABLE invites ADD CONSTRAINT invites_funding_chk CHECK (funding IN ('none', 'operator', 'purchase'));
ALTER TABLE invites ADD CONSTRAINT invites_mana_chk CHECK (mana_tenths >= 0 AND mana_tenths <= 100000 AND (mana_tenths = 0) = (funding = 'none'));
CREATE UNIQUE INDEX invites_order_uq ON invites (order_id) WHERE order_id IS NOT NULL;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- payments: one order per checkout; the provider's webhook turns it paid exactly once
CREATE SEQUENCE receipt_seq;
CREATE TABLE orders (
  id                  uuid PRIMARY KEY,
  user_id             uuid NOT NULL REFERENCES users(id),
  provider            text NOT NULL,
  provider_session_id text,
  provider_payment_id text,
  kind                text NOT NULL,
  amount_yen          integer NOT NULL,
  mana_tenths         integer NOT NULL,
  tax_rate_bps        integer NOT NULL,
  tax_yen             integer NOT NULL,
  status              text NOT NULL DEFAULT 'created',
  idempotency_key     text NOT NULL,
  checkout_url        text,
  livemode            boolean NOT NULL,
  invite_id           uuid,
  receipt_no          text UNIQUE,
  failure_code        text,
  paid_at             timestamptz,
  refunded_at         timestamptz,
  refunded_yen        integer NOT NULL DEFAULT 0,
  test                boolean NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_kind_chk CHECK (kind IN ('invite_gem', 'topup_gem')),
  CONSTRAINT orders_status_chk CHECK (status IN ('created', 'awaiting', 'paid', 'failed', 'expired', 'refunded')),
  CONSTRAINT orders_amount_chk CHECK (amount_yen >= 1 AND amount_yen <= 1000000 AND mana_tenths >= 1 AND tax_yen >= 0 AND refunded_yen >= 0 AND refunded_yen <= amount_yen),
  CONSTRAINT orders_key_uq UNIQUE (user_id, idempotency_key)
);
CREATE UNIQUE INDEX orders_session_uq ON orders (provider, provider_session_id) WHERE provider_session_id IS NOT NULL;
CREATE INDEX orders_user_idx ON orders (user_id, created_at);

-- every webhook delivery, once (the provider's event id is unique): no payload is stored, only what decided the outcome
CREATE TABLE payment_events (
  id          uuid PRIMARY KEY,
  provider    text NOT NULL,
  event_id    text NOT NULL,
  type        text NOT NULL,
  order_id    uuid REFERENCES orders(id),
  outcome     text NOT NULL,
  test        boolean NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_events_uq UNIQUE (provider, event_id)
);
