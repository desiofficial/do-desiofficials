-- Optional payer-provided details to help an administrator reconcile a submitted UTR.
ALTER TABLE store_orders ADD COLUMN payment_app TEXT;
ALTER TABLE store_orders ADD COLUMN payment_time TEXT;
ALTER TABLE store_orders ADD COLUMN payer_last4 TEXT;
-- Existing orders retain the original 24-hour reservation window; new orders
-- record the configured hold period at creation time.
ALTER TABLE store_orders ADD COLUMN hold_minutes INTEGER NOT NULL DEFAULT 1440;
