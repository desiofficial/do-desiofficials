-- Payment hardening: reservation guard and order/payment metadata.
-- D1 records each migration once; table/index creation is safe to repeat.
ALTER TABLE store_orders ADD COLUMN stock_released_at TEXT DEFAULT 'legacy-not-reserved';
ALTER TABLE store_orders ADD COLUMN verified_by TEXT;
ALTER TABLE store_orders ADD COLUMN decided_at TEXT;
ALTER TABLE store_orders ADD COLUMN reject_reason TEXT;
ALTER TABLE store_orders ADD COLUMN refund_note TEXT;
CREATE TABLE IF NOT EXISTS stock_reservation_guard (
  ok INTEGER NOT NULL CHECK (ok = 1)
);

CREATE TABLE IF NOT EXISTS rate_limit_events (
  bucket_key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS order_open_limit_guard (
  ok INTEGER NOT NULL CHECK (ok = 1)
);

CREATE TABLE IF NOT EXISTS payment_references (
  utr TEXT PRIMARY KEY,
  source TEXT NOT NULL CHECK (source IN ('store', 'membership')),
  record_id TEXT NOT NULL,
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS payment_reference_guard (
  ok INTEGER NOT NULL CHECK (ok = 1)
);
CREATE INDEX IF NOT EXISTS idx_payment_references_record
  ON payment_references(source, record_id);
-- Preserve existing references; OR IGNORE safely keeps the first record if
-- historical store and membership data already contain the same reference.
INSERT OR IGNORE INTO payment_references (utr, source, record_id, submitted_at)
SELECT payment_reference, 'store', id, COALESCE(payment_submitted_at, created_at)
FROM store_orders
WHERE payment_reference IS NOT NULL AND payment_reference <> '';
INSERT OR IGNORE INTO payment_references (utr, source, record_id, submitted_at)
SELECT UPPER(TRIM(utr)), 'membership', id, COALESCE(created_at, CURRENT_TIMESTAMP)
FROM membership_payments
WHERE utr IS NOT NULL AND TRIM(utr) <> '';

CREATE TRIGGER IF NOT EXISTS stock_reservation_guard_fail
BEFORE INSERT ON stock_reservation_guard
WHEN NEW.ok <> 1
BEGIN
  SELECT RAISE(ABORT, 'stock_reservation_guard: Not enough stock');
END;
CREATE TRIGGER IF NOT EXISTS order_open_limit_guard_fail
BEFORE INSERT ON order_open_limit_guard
WHEN NEW.ok <> 1
BEGIN
  SELECT RAISE(ABORT, 'order_open_limit_guard: maximum three open unpaid orders');
END;
CREATE TRIGGER IF NOT EXISTS payment_reference_guard_fail
BEFORE INSERT ON payment_reference_guard
WHEN NEW.ok <> 1
BEGIN
  SELECT RAISE(ABORT, 'payment_reference_guard: order no longer accepts a UTR');
END;
