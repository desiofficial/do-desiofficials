-- Razorpay Standard Checkout metadata for storefront orders.
ALTER TABLE store_orders ADD COLUMN razorpay_order_id TEXT;
ALTER TABLE store_orders ADD COLUMN razorpay_payment_id TEXT;
ALTER TABLE store_orders ADD COLUMN razorpay_signature TEXT;
ALTER TABLE store_orders ADD COLUMN payment_gateway TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_store_orders_razorpay_order ON store_orders(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_store_orders_razorpay_payment ON store_orders(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;
