-- Optional payer-provided details to help an administrator reconcile a submitted UTR.
ALTER TABLE store_orders ADD COLUMN payment_app TEXT;
ALTER TABLE store_orders ADD COLUMN payment_time TEXT;
ALTER TABLE store_orders ADD COLUMN payer_last4 TEXT;
