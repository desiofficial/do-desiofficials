import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "migrations"
FILES = [MIGRATIONS / f"{n:04d}_{name}.sql" for n, name in [
    (1, "base_schema"), (2, "store_orders"), (3, "product_inventory"),
    (4, "unique_store_payment_reference"), (5, "payments_hardening"),
    (6, "store_payment_metadata"), (7, "do_ids_and_sellers"), (8, "seller_plans_terms"),
    (9, "seller_commission_five_percent"), (10, "product_back_image"),
    (11, "razorpay_checkout")
]]

def apply(db, path):
    db.executescript(path.read_text(encoding="utf-8"))

def app_tables(db):
    return {r[0] for r in db.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ) if r[0] != "d1_migrations"}

def run_fresh():
    db = sqlite3.connect(":memory:")
    for path in FILES:
        apply(db, path)
    tables = app_tables(db)
    assert len(tables) == 34, f"fresh schema expected 34 application tables, got {len(tables)}: {sorted(tables)}"
    assert {"articles", "customers", "products", "membership_payments", "store_orders",
            "store_order_items", "product_inventory", "payment_references"} <= tables
    assert db.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='idx_membership_payments_utr'").fetchone()[0] == 1
    assert db.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='idx_store_orders_unique_payment_reference'").fetchone()[0] == 1
    columns = {row[1] for row in db.execute("PRAGMA table_info(store_orders)")}
    assert {"payment_app", "payment_time", "payer_last4", "hold_minutes", "razorpay_order_id", "razorpay_payment_id", "razorpay_signature", "payment_gateway"} <= columns
    product_columns = {row[1] for row in db.execute("PRAGMA table_info(products)")}
    assert "back_image_url" in product_columns
    assert db.execute("SELECT commission_pct FROM sellers").fetchall() == [], "No seller rows should exist in a fresh schema"
    default_pct = db.execute("SELECT dflt_value FROM pragma_table_info('sellers') WHERE name='commission_pct'").fetchone()[0]
    assert default_pct == "5", f"new sellers must default to 5 percent, got {default_pct}"
    db.close()
    print("PASS fresh Preview DB: 0001–0011 create application tables, seller hub and five-percent commission migration")

def run_existing_production_base():
    db = sqlite3.connect(":memory:")
    apply(db, FILES[0])
    db.execute("INSERT INTO customers (id, collector_id, full_name, email, member_id, created_at) VALUES ('keep-customer','keep-collector','Keep Me','keep@example.test','DO-OLD111','2026-01-02 10:00:00')")
    db.execute("INSERT INTO customers (id, collector_id, full_name, email, member_id, created_at) VALUES ('first-customer','first-collector','First','first@example.test',NULL,'2025-12-30 09:00:00')")
    db.execute("INSERT INTO membership_payments (id, customer_id, plan, amount, utr) VALUES ('keep-payment','keep-customer','test',49,'123456789012')")
    before = db.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%' ORDER BY type,name").fetchall()
    apply(db, FILES[0])
    after = db.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%' ORDER BY type,name").fetchall()
    assert before == after, "0001 must be a schema no-op on an existing production base"
    assert db.execute("SELECT COUNT(*) FROM membership_payments WHERE id='keep-payment'").fetchone()[0] == 1
    for path in FILES[1:-3]:
        apply(db, path)
    db.execute("INSERT INTO sellers (id, customer_id, shop_name, shop_slug, phone, city, pincode, upi_id, commission_pct, created_at) VALUES ('seller-test', 'keep-customer', 'Test Shop', 'test-shop', '9876543210', 'Jaipur', '302001', 'seller@upi', 10, '2026-12-02')")
    apply(db, FILES[-3])
    assert db.execute("SELECT commission_pct FROM sellers WHERE id='seller-test'").fetchone()[0] == 5, "0009 must convert existing seller commission to 5 percent"
    apply(db, FILES[-2])
    assert "back_image_url" in {row[1] for row in db.execute("PRAGMA table_info(products)")}
    apply(db, FILES[-1])
    assert {"razorpay_order_id", "razorpay_payment_id", "razorpay_signature", "payment_gateway"} <= {row[1] for row in db.execute("PRAGMA table_info(store_orders)")}
    tables = app_tables(db)
    assert len(tables) == 34, f"existing base + 0002–0011 expected 34 application tables, got {len(tables)}"
    ids = dict(db.execute("SELECT id, member_id FROM customers"))
    assert ids == {"first-customer": "DO2026-1", "keep-customer": "DO2026-2"}, f"DO IDs must follow join order, got {ids}"
    assert db.execute("SELECT old_member_id FROM member_id_history WHERE customer_id='keep-customer'").fetchone()[0] == "DO-OLD111"
    assert db.execute("SELECT value FROM do_sequences WHERE name='member'").fetchone()[0] == 2
    db.execute("INSERT INTO customers (id, collector_id, full_name, email, member_id) VALUES ('new-one','new-collector','New','new@example.test','DO2026-3')")
    db.execute("UPDATE do_sequences SET value = 3 WHERE name='member'")
    apply(db, FILES[6])
    assert dict(db.execute("SELECT id, member_id FROM customers"))["keep-customer"] == "DO2026-2", "0007 must only renumber once"
    assert db.execute("SELECT value FROM do_sequences WHERE name='member'").fetchone()[0] == 3
    assert db.execute("SELECT COUNT(*) FROM payment_references WHERE utr='123456789012' AND source='membership'").fetchone()[0] == 1
    columns = {row[1] for row in db.execute("PRAGMA table_info(store_orders)")}
    assert {"payment_app", "payment_time", "payer_last4", "hold_minutes"} <= columns
    db.close()
    print("PASS existing production base: 0001 is a no-op; 0002–0011 apply, preserve records and number DO IDs once")

def check_migration_folder():
    actual = sorted(p.name for p in MIGRATIONS.glob("*.sql"))
    expected = sorted(p.name for p in FILES)
    assert actual == expected, f"migrations/ must match the tested list exactly: extra={sorted(set(actual) - set(expected))} missing={sorted(set(expected) - set(actual))}"
    numbers = [name.split("_", 1)[0] for name in actual]
    assert len(numbers) == len(set(numbers)), f"migration numbers must be unique, got {numbers}"


if __name__ == "__main__":
    check_migration_folder()
    for path in FILES:
        assert path.exists(), f"missing migration: {path}"
    run_fresh()
    run_existing_production_base()
