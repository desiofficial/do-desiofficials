-- Payment hardening: reservation guard and order/payment metadata.
-- D1 records each migration once; table/index creation is safe to repeat.
ALTER TABLE store_orders ADD COLUMN stock_released_at TEXT;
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
