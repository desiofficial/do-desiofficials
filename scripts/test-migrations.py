import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "migrations"
FILES = [MIGRATIONS / f"{n:04d}_{name}.sql" for n, name in [
    (1, "base_schema"), (2, "store_orders"), (3, "product_inventory"),
    (4, "unique_store_payment_reference"), (5, "payments_hardening"),
    (6, "store_payment_metadata")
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
    assert len(tables) == 26, f"fresh schema expected 26 application tables, got {len(tables)}: {sorted(tables)}"
    assert {"articles", "customers", "products", "membership_payments", "store_orders",
            "store_order_items", "product_inventory", "payment_references"} <= tables
    assert db.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='idx_membership_payments_utr'").fetchone()[0] == 1
    assert db.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='idx_store_orders_unique_payment_reference'").fetchone()[0] == 1
    columns = {row[1] for row in db.execute("PRAGMA table_info(store_orders)")}
    assert {"payment_app", "payment_time", "payer_last4", "hold_minutes"} <= columns
    db.close()
    print("PASS fresh Preview DB: 0001–0006 create 26 application tables and payment metadata")

def run_existing_production_base():
    db = sqlite3.connect(":memory:")
    apply(db, FILES[0])
    db.execute("INSERT INTO customers (id, collector_id, full_name, email) VALUES ('keep-customer','keep-collector','Keep Me','keep@example.test')")
    db.execute("INSERT INTO membership_payments (id, customer_id, plan, amount, utr) VALUES ('keep-payment','keep-customer','test',49,'123456789012')")
    before = db.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%' ORDER BY type,name").fetchall()
    apply(db, FILES[0])
    after = db.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%' ORDER BY type,name").fetchall()
    assert before == after, "0001 must be a schema no-op on an existing production base"
    assert db.execute("SELECT COUNT(*) FROM membership_payments WHERE id='keep-payment'").fetchone()[0] == 1
    for path in FILES[1:]:
        apply(db, path)
    tables = app_tables(db)
    assert len(tables) == 26, f"existing base + 0002–0006 expected 26 application tables, got {len(tables)}"
    assert db.execute("SELECT COUNT(*) FROM payment_references WHERE utr='123456789012' AND source='membership'").fetchone()[0] == 1
    columns = {row[1] for row in db.execute("PRAGMA table_info(store_orders)")}
    assert {"payment_app", "payment_time", "payer_last4", "hold_minutes"} <= columns
    db.close()
    print("PASS existing production base: 0001 is a no-op; 0002–0006 apply and preserve records")

if __name__ == "__main__":
    for path in FILES:
        assert path.exists(), f"missing migration: {path}"
    run_fresh()
    run_existing_production_base()
