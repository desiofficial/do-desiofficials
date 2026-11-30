-- Per-size inventory for the DO storefront.
-- Stock is explicitly initialized by an administrator; no guessed stock is assigned.
CREATE TABLE IF NOT EXISTS product_inventory (
  product_id TEXT NOT NULL,
  size TEXT NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0 AND stock <= 9999),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (product_id, size),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_product_inventory_product
  ON product_inventory(product_id);
