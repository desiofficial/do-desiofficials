-- 0008: DO Seller plan (₹999 / 30 days), seller collab themes and Terms & Conditions acceptance log.
-- Safe to re-run. The Worker also creates these tables on first use (ensureDOSchema).

CREATE TABLE IF NOT EXISTS seller_plans (
    seller_id TEXT PRIMARY KEY,
    plan TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    last_payment_id TEXT,
    updated_at TEXT NOT NULL
  );

CREATE TABLE IF NOT EXISTS seller_collab (
    seller_id TEXT PRIMARY KEY,
    template TEXT NOT NULL,
    accent TEXT NOT NULL,
    headline TEXT,
    tagline TEXT,
    updated_at TEXT NOT NULL
  );

CREATE TABLE IF NOT EXISTS terms_acceptances (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    terms_version TEXT NOT NULL,
    context TEXT NOT NULL,
    ip_country TEXT,
    accepted_at TEXT NOT NULL
  );

CREATE INDEX IF NOT EXISTS idx_terms_customer ON terms_acceptances(customer_id, terms_version);
