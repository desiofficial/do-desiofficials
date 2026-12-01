-- DO ID sequence (DO2026-1, DO2026-2, ...) and the Sell on DO seller hub.
-- The Worker runs this same SQL on demand (ensureDOSchema), so applying this file is optional and idempotent.
-- Existing customers are renumbered once in join order; their old IDs are kept in member_id_history.

CREATE TABLE IF NOT EXISTS do_sequences (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS member_id_history (
  customer_id TEXT PRIMARY KEY,
  old_member_id TEXT,
  new_member_id TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sellers (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL UNIQUE,
  shop_name TEXT NOT NULL,
  shop_slug TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  pincode TEXT NOT NULL,
  upi_id TEXT NOT NULL,
  gstin TEXT,
  category TEXT,
  about TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  admin_note TEXT,
  commission_pct INTEGER NOT NULL DEFAULT 10,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS seller_products (
  product_id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'review',
  review_note TEXT,
  mrp INTEGER,
  submitted_at TEXT NOT NULL,
  decided_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_seller_products_seller ON seller_products(seller_id);

CREATE TABLE IF NOT EXISTS seller_fulfilments (
  order_id TEXT NOT NULL,
  seller_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'packed',
  courier TEXT,
  tracking TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (order_id, seller_id)
);

INSERT OR IGNORE INTO member_id_history (customer_id, old_member_id, new_member_id)
  SELECT c.id, c.member_id, 'DO2026-' || o.n
  FROM customers c
  JOIN (SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, rowid) AS n FROM customers) o ON o.id = c.id
  WHERE NOT EXISTS (SELECT 1 FROM do_sequences WHERE name = 'member');

UPDATE customers
  SET member_id = (SELECT h.new_member_id FROM member_id_history h WHERE h.customer_id = customers.id)
  WHERE NOT EXISTS (SELECT 1 FROM do_sequences WHERE name = 'member')
    AND id IN (SELECT customer_id FROM member_id_history);

INSERT OR IGNORE INTO do_sequences (name, value)
  SELECT 'member', COUNT(*) FROM customers;
