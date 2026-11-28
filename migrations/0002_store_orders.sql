-- Isolated storefront order tables. Existing tables and records are not altered.
CREATE TABLE IF NOT EXISTS store_orders (
  id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  delivery_pincode TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
  order_status TEXT NOT NULL DEFAULT 'awaiting_payment',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  payment_reference TEXT UNIQUE,
  created_at TEXT NOT NULL,
  payment_submitted_at TEXT,
  payment_verified_at TEXT,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_store_orders_created_at
  ON store_orders(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_store_orders_payment_status
  ON store_orders(payment_status);

CREATE TABLE IF NOT EXISTS store_order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_code TEXT NOT NULL,
  product_name TEXT NOT NULL,
  size TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  line_total INTEGER NOT NULL CHECK (line_total >= 0),
  FOREIGN KEY (order_id) REFERENCES store_orders(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_store_order_items_order_id
  ON store_order_items(order_id);
