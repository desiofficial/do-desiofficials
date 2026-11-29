CREATE UNIQUE INDEX IF NOT EXISTS idx_store_orders_unique_payment_reference
ON store_orders(payment_reference)
WHERE payment_reference IS NOT NULL AND payment_reference <> '';
