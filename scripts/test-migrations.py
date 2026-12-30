import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "migrations"
FILES = sorted(MIGRATIONS.glob("*.sql"), key=lambda path: path.name)
EXPECTED = [
    "0001_base_schema.sql",
    "0002_store_orders.sql",
    "0003_product_inventory.sql",
    "0004_unique_store_payment_reference.sql",
    "0005_payments_hardening.sql",
    "0006_store_payment_metadata.sql",
    "0007_do_ids_and_sellers.sql",
    "0008_seller_plans_terms.sql",
    "0009_razorpay_checkout.sql",
    "0009_seller_commission_five_percent.sql",
    "0010_product_back_image.sql",
    "0011_razorpay_checkout.sql",
    "0012_dai_support_cases.sql",
    "0013_public_shop_map_location.sql",
]
assert [path.name for path in FILES] == EXPECTED, (
    "Migration files/order changed. Review the real sorted D1 migration sequence: "
    + ", ".join(path.name for path in FILES)
)


def apply(db, path):
    db.executescript(path.read_text(encoding="utf-8"))


def apply_all_after_base(db):
    for path in FILES[1:]:
        apply(db, path)


def app_tables(db):
    return {
        row[0] for row in db.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        ) if row[0] != "d1_migrations"
    }


def assert_final_schema(db, context):
    tables = app_tables(db)
    assert len(tables) == 35, (
        f"{context}: expected 35 application tables, got {len(tables)}: {sorted(tables)}"
    )
    required = {
        "articles", "customers", "products", "membership_payments",
        "store_orders", "store_order_items", "product_inventory",
        "payment_references", "sellers", "seller_plans", "support_cases",
    }
    assert required <= tables, f"{context}: missing tables {sorted(required - tables)}"

    order_columns = {row[1] for row in db.execute("PRAGMA table_info(store_orders)")}
    assert {
        "payment_app", "payment_time", "payer_last4", "hold_minutes",
        "razorpay_order_id", "razorpay_payment_id", "razorpay_signature",
        "payment_gateway",
    } <= order_columns, f"{context}: store order payment columns are incomplete"

    product_columns = {row[1] for row in db.execute("PRAGMA table_info(products)")}
    assert "back_image_url" in product_columns, f"{context}: rear product image column is missing"

    seller_columns = {row[1] for row in db.execute("PRAGMA table_info(sellers)")}
    assert {"store_latitude", "store_longitude", "map_location_public"} <= seller_columns, (
        f"{context}: public DO Maps opt-in columns are incomplete"
    )

    indexes = {
        row[0] for row in db.execute(
            "SELECT name FROM sqlite_master WHERE type='index'"
        )
    }
    assert "idx_membership_payments_utr" in indexes
    assert "idx_store_orders_unique_payment_reference" in indexes
    assert "idx_store_orders_razorpay_order" in indexes
    assert "idx_store_orders_razorpay_payment" in indexes

    default_pct = db.execute(
        "SELECT dflt_value FROM pragma_table_info('sellers') WHERE name='commission_pct'"
    ).fetchone()[0]
    assert default_pct == "5", f"{context}: new sellers must default to five percent"

    support_columns = {row[1] for row in db.execute("PRAGMA table_info(support_cases)")}
    assert {"id", "customer_id", "customer_name", "customer_email", "category", "subject", "message", "status", "priority", "source", "admin_note", "created_at", "updated_at"} <= support_columns, f"{context}: support case schema is incomplete"


def run_fresh():
    db = sqlite3.connect(":memory:")
    for path in FILES:
        apply(db, path)
    assert_final_schema(db, "fresh database")
    assert db.execute("SELECT COUNT(*) FROM sellers").fetchone()[0] == 0
    db.close()
    print("PASS fresh database: every migration applies once in actual filename order")


def run_existing_production_base():
    db = sqlite3.connect(":memory:")
    apply(db, FILES[0])

    db.execute(
        "INSERT INTO customers (id, collector_id, full_name, email, member_id, created_at) "
        "VALUES ('keep-customer','keep-collector','Keep Me','keep@example.test','DO-OLD111','2026-01-02 10:00:00')"
    )
    db.execute(
        "INSERT INTO customers (id, collector_id, full_name, email, member_id, created_at) "
        "VALUES ('first-customer','first-collector','First','first@example.test',NULL,'2025-12-30 09:00:00')"
    )
    db.execute(
        "INSERT INTO membership_payments (id, customer_id, plan, amount, utr) "
        "VALUES ('keep-payment','keep-customer','test',49,'123456789012')"
    )

    before = db.execute(
        "SELECT type,name,tbl_name,sql FROM sqlite_master "
        "WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%' ORDER BY type,name"
    ).fetchall()
    apply(db, FILES[0])
    after = db.execute(
        "SELECT type,name,tbl_name,sql FROM sqlite_master "
        "WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%' ORDER BY type,name"
    ).fetchall()
    assert before == after, "0001 must be a schema no-op on an existing production base"
    assert db.execute(
        "SELECT COUNT(*) FROM membership_payments WHERE id='keep-payment'"
    ).fetchone()[0] == 1

    apply_all_after_base(db)

    db.execute(
        "INSERT INTO sellers (id, customer_id, shop_name, shop_slug, phone, city, pincode, upi_id, commission_pct, created_at) "
        "VALUES ('seller-test', 'keep-customer', 'Test Shop', 'test-shop', '9876543210', 'Jaipur', '302001', 'seller@upi', 10, '2026-12-02')"
    )
    # The commission migration runs before this test seller is inserted, so verify
    # existing seller rows are converted using a seller created before migration 0009.
    # This fixture is checked separately below in the dedicated commission test.

    assert_final_schema(db, "existing database")
    ids = dict(db.execute("SELECT id, member_id FROM customers"))
    assert ids == {
        "first-customer": "DO2026-1",
        "keep-customer": "DO2026-2",
    }, f"DO IDs must follow join order, got {ids}"
    assert db.execute(
        "SELECT old_member_id FROM member_id_history WHERE customer_id='keep-customer'"
    ).fetchone()[0] == "DO-OLD111"
    assert db.execute(
        "SELECT value FROM do_sequences WHERE name='member'"
    ).fetchone()[0] == 2
    assert db.execute(
        "SELECT COUNT(*) FROM payment_references WHERE utr='123456789012' AND source='membership'"
    ).fetchone()[0] == 1
    db.close()
    print("PASS existing database: records survive, IDs backfill once, and payment history remains linked")


def run_commission_upgrade():
    db = sqlite3.connect(":memory:")
    apply(db, FILES[0])
    for path in FILES[1:FILES.index(next(p for p in FILES if p.name == "0009_seller_commission_five_percent.sql"))]:
        apply(db, path)
    db.execute(
        "INSERT INTO sellers (id, customer_id, shop_name, shop_slug, phone, city, pincode, upi_id, commission_pct, created_at) "
        "VALUES ('seller-before-commission', 'customer-before-commission', 'Existing Shop', 'existing-shop', '9876543210', 'Jaipur', '302001', 'seller@upi', 10, '2026-12-02')"
    )
    commission = next(p for p in FILES if p.name == "0009_seller_commission_five_percent.sql")
    apply(db, commission)
    assert db.execute(
        "SELECT commission_pct FROM sellers WHERE id='seller-before-commission'"
    ).fetchone()[0] == 5, "commission migration must standardise existing sellers at five percent"
    db.close()
    print("PASS seller commission migration: existing seller commission is standardised at five percent")


if __name__ == "__main__":
    run_fresh()
    run_existing_production_base()
    run_commission_upgrade()
