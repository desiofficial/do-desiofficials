-- DO central payment ledger and auditable order timeline.
-- Additive only: existing UPI/manual records and store orders remain unchanged.
-- No payment is marked paid by this migration.

CREATE TABLE IF NOT EXISTS do_payment_transactions (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  purpose TEXT NOT NULL CHECK (purpose IN ('membership', 'seller_plan', 'store_order', 'other')),
  reference_id TEXT NOT NULL,
  plan_key TEXT,
  expected_amount_paise INTEGER NOT NULL CHECK (expected_amount_paise > 0),
  received_amount_paise INTEGER,
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  provider TEXT NOT NULL DEFAULT 'razorpay',
  provider_order_id TEXT,
  provider_payment_link_id TEXT,
  provider_payment_id TEXT,
  checkout_url TEXT,
  status TEXT NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'pending', 'paid', 'underpaid', 'overpaid', 'failed', 'expired', 'refunded', 'review')),
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_do_payment_provider_payment
  ON do_payment_transactions(provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_do_payment_provider_link
  ON do_payment_transactions(provider, provider_payment_link_id)
  WHERE provider_payment_link_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_do_payment_reference
  ON do_payment_transactions(purpose, reference_id, created_at);

CREATE INDEX IF NOT EXISTS idx_do_payment_customer
  ON do_payment_transactions(customer_id, created_at);

CREATE INDEX IF NOT EXISTS idx_do_payment_status
  ON do_payment_transactions(status, created_at);

CREATE TABLE IF NOT EXISTS do_payment_webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'razorpay',
  provider_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  transaction_id TEXT,
  payload_sha256 TEXT,
  processing_status TEXT NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed')),
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at TEXT,
  error_message TEXT,
  UNIQUE(provider, provider_event_id)
);

CREATE INDEX IF NOT EXISTS idx_do_payment_events_transaction
  ON do_payment_webhook_events(transaction_id, received_at);

CREATE TABLE IF NOT EXISTS store_order_status_history (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  status TEXT NOT NULL,
  note TEXT,
  actor_type TEXT NOT NULL DEFAULT 'system'
    CHECK (actor_type IN ('system', 'customer', 'seller', 'admin', 'courier')),
  actor_id TEXT,
  source TEXT NOT NULL DEFAULT 'do',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_store_order_history_order
  ON store_order_status_history(order_id, created_at);
