-- PREVIEW-ONLY TEST DATA. NEVER execute against production.
-- SAFETY CHECK: this file is only for database do-desiofficials-test.
-- Run only with: npm run seed:preview
-- The guarded script verifies wrangler.preview-migrations.jsonc and refuses
-- wrangler.jsonc / any database name other than do-desiofficials-test.
-- These TEST products intentionally reuse the storefront fallback IDs.

INSERT INTO products (id, name, description, category, price, image_url, stock, status, slug)
VALUES
  ('do-001', '[TEST] Full-Sleeve T-Shirt', 'PREVIEW TEST PRODUCT — not for sale.', 'TEST', 4999, 'assets/images/3.png', 25, 'live', 'preview-test-do-001'),
  ('do-002', '[TEST] Joggers', 'PREVIEW TEST PRODUCT — not for sale.', 'TEST', 9999, 'assets/images/4.png', 25, 'live', 'preview-test-do-002'),
  ('do-003', '[TEST] Signature Hoodie', 'PREVIEW TEST PRODUCT — not for sale.', 'TEST', 11999, 'assets/images/5.png', 25, 'live', 'preview-test-do-003')
ON CONFLICT(id) DO UPDATE SET
  name=excluded.name, description=excluded.description, category=excluded.category,
  price=excluded.price, image_url=excluded.image_url, stock=excluded.stock,
  status=excluded.status, slug=excluded.slug;

INSERT INTO product_inventory (product_id, size, stock)
VALUES
  ('do-001','S',5),('do-001','M',5),('do-001','L',5),('do-001','XL',5),('do-001','XXL',5),
  ('do-002','S',5),('do-002','M',5),('do-002','L',5),('do-002','XL',5),('do-002','XXL',5),
  ('do-003','S',5),('do-003','M',5),('do-003','L',5),('do-003','XL',5),('do-003','XXL',5)
ON CONFLICT(product_id, size) DO UPDATE SET stock=excluded.stock, updated_at=CURRENT_TIMESTAMP;
